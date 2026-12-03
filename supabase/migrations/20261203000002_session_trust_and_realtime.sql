-- ============================================================
-- SkillGRID — 20261203000002_session_trust_and_realtime.sql
--
-- Two production problems found in review:
--
-- 1. Single-session enforcement was a no-op. `register_user_session`
--    stored the refresh token, but Supabase rotates refresh tokens on
--    every refresh, so the lookup never matched. `is_session_valid`
--    then fell through `v_revoked is null` (NULL when no row matched)
--    and returned TRUE. The app now stores the stable `session_id` JWT
--    claim instead, and this migration makes the "unknown row" case
--    explicit instead of accidental.
--
-- 2. The session RPCs trusted the caller's `p_user_id`. Any signed-in
--    user could revoke every session of any other user (a denial of
--    service) by calling `revoke_all_user_sessions('<their id>')`.
--    They now refuse to touch a user other than `auth.uid()`.
--
-- It also adds `notifications` to the Realtime publication, which the
-- app's notification surface subscribes to.
-- ============================================================

-- ------------------------------------------------------------
-- Caller identity guards
-- ------------------------------------------------------------
create or replace function public.register_user_session(
  p_user_id uuid,
  p_session_id text,
  p_user_agent text default null,
  p_ip_address inet default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only the owner of the session may register it. `auth.uid()` is null for
  -- anon keys and service role; anon must not reach these functions at all,
  -- and the app never needs a service-role call, so require an exact match.
  if auth.uid() is distinct from p_user_id then
    raise exception 'cannot register a session for another user'
      using errcode = '42501';
  end if;

  if p_session_id is null or btrim(p_session_id) = '' then
    raise exception 'session id is required' using errcode = '22023';
  end if;

  update public.user_sessions
  set revoked_at = now()
  where user_id = p_user_id
    and revoked_at is null
    and session_id <> p_session_id;

  insert into public.user_sessions (user_id, session_id, user_agent, ip_address)
  values (p_user_id, p_session_id, p_user_agent, p_ip_address)
  on conflict (user_id, session_id) do update
    set last_activity = now(),
        revoked_at = null,
        user_agent = coalesce(excluded.user_agent, public.user_sessions.user_agent);
end;
$$;

create or replace function public.revoke_user_session(
  p_user_id uuid,
  p_session_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'cannot revoke another user''s session'
      using errcode = '42501';
  end if;

  update public.user_sessions
  set revoked_at = now()
  where user_id = p_user_id
    and session_id = p_session_id
    and revoked_at is null;
end;
$$;

create or replace function public.revoke_all_user_sessions(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'cannot revoke another user''s sessions'
      using errcode = '42501';
  end if;

  update public.user_sessions
  set revoked_at = now()
  where user_id = p_user_id
    and revoked_at is null;
end;
$$;

-- ------------------------------------------------------------
-- is_session_valid: make the unknown-row case explicit.
-- A missing row means "not registered yet" (browser predates this
-- feature, or sign-in raced the first request), not "revoked".
-- A row that exists and has revoked_at set is the only "no".
-- ------------------------------------------------------------
create or replace function public.is_session_valid(
  p_user_id uuid,
  p_session_id text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_revoked timestamptz;
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'cannot inspect another user''s session'
      using errcode = '42501';
  end if;

  select revoked_at into v_revoked
  from public.user_sessions
  where user_id = p_user_id
    and session_id = p_session_id;

  if not found then
    return true;
  end if;

  return v_revoked is null;
end;
$$;

-- ------------------------------------------------------------
-- Function privileges: these all trust `auth.uid()`, so only a
-- signed-in user may execute them. A fresh function is executable by
-- PUBLIC by default; revoke that before granting the one role we need.
-- ------------------------------------------------------------
revoke execute on function public.register_user_session(uuid, text, text, inet) from public, anon;
revoke execute on function public.revoke_user_session(uuid, text) from public, anon;
revoke execute on function public.revoke_all_user_sessions(uuid) from public, anon;
revoke execute on function public.is_session_valid(uuid, text) from public, anon;

grant execute on function public.register_user_session(uuid, text, text, inet) to authenticated;
grant execute on function public.revoke_user_session(uuid, text) to authenticated;
grant execute on function public.revoke_all_user_sessions(uuid) to authenticated;
grant execute on function public.is_session_valid(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- Notifications: fast unread counts + Realtime delivery.
-- ------------------------------------------------------------
create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id)
  where read_at is null;

do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    raise notice 'publication supabase_realtime not found; skipping';
    return;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end
$$;
