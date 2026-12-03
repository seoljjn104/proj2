-- ============================================================
-- SkillGRID — 20261204000002_scaling_indexes_and_inbox.sql
--
-- Additive scaling pass:
--   1. Hot-path indexes for notifications/reports/sessions.
--   2. Conversation inbox RPC to avoid client-side message fanout.
--   3. Lightweight abuse guard on session proposals.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Indexes
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_notifications_session
  ON public.notifications (session_id);

CREATE INDEX IF NOT EXISTS idx_reports_reporter_created
  ON public.reports (reporter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reports_status_created
  ON public.reports (status, created_at DESC);

-- Supports session list/history scans by participant.
CREATE INDEX IF NOT EXISTS idx_sessions_requester_created
  ON public.sessions (requester_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_provider_created
  ON public.sessions (provider_id, created_at DESC);

-- ------------------------------------------------------------
-- 2. Conversation inbox RPC
--    Returns one row per session that has at least one message,
--    scoped to the authenticated participant.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_message_threads(p_limit integer DEFAULT 60)
RETURNS TABLE (
  session_id      uuid,
  partner_id      uuid,
  partner_name    text,
  partner_avatar  text,
  preview         text,
  from_me         boolean,
  at              timestamptz,
  needs_you       boolean,
  skill           text,
  status          text,
  scheduled_at    timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH me AS (
    SELECT auth.uid() AS uid
  ),
  latest AS (
    SELECT DISTINCT ON (m.session_id)
      m.session_id,
      m.sender_id,
      m.content,
      m.created_at,
      m.read_at
    FROM public.messages m
    JOIN public.sessions s ON s.id = m.session_id
    JOIN me ON TRUE
    WHERE me.uid IS NOT NULL
      AND (s.requester_id = me.uid OR s.provider_id = me.uid)
    ORDER BY m.session_id, m.created_at DESC, m.id DESC
  )
  SELECT
    l.session_id,
    CASE WHEN s.requester_id = me.uid THEN s.provider_id ELSE s.requester_id END AS partner_id,
    p.name AS partner_name,
    p.avatar_url AS partner_avatar,
    l.content AS preview,
    (l.sender_id = me.uid) AS from_me,
    l.created_at AS at,
    (l.sender_id <> me.uid AND l.read_at IS NULL) AS needs_you,
    st.name AS skill,
    s.status,
    s.scheduled_at
  FROM latest l
  JOIN me ON TRUE
  JOIN public.sessions s ON s.id = l.session_id
  LEFT JOIN public.profiles p
    ON p.id = CASE WHEN s.requester_id = me.uid THEN s.provider_id ELSE s.requester_id END
  LEFT JOIN public.skill_tags st ON st.id = s.teach_tag_id
  ORDER BY l.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 60), 1), 200);
$$;

REVOKE ALL ON FUNCTION public.get_message_threads(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_message_threads(integer) TO authenticated, service_role;

-- ------------------------------------------------------------
-- 3. Lightweight proposal abuse guard
--    Limits burst proposal creation per requester. This is not a full
--    rate-limit system, but it prevents trivial spam/flood writes.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.propose_session(
  p_provider        uuid,
  p_scheduled_at    timestamptz,
  p_duration_minutes integer DEFAULT 60,
  p_teach_tag_id    bigint  DEFAULT NULL,
  p_learn_tag_id    bigint  DEFAULT NULL,
  p_message         text    DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id  uuid;
  v_recent integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF p_provider IS NULL OR p_provider = v_uid THEN
    RAISE EXCEPTION 'Choose another member to propose to' USING ERRCODE = '22023';
  END IF;
  IF p_scheduled_at IS NULL OR p_scheduled_at <= now() THEN
    RAISE EXCEPTION 'Choose a time in the future' USING ERRCODE = '22007';
  END IF;
  IF p_duration_minutes IS NULL OR p_duration_minutes < 15 OR p_duration_minutes > 480 THEN
    RAISE EXCEPTION 'Duration must be between 15 and 480 minutes' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_recent
  FROM public.sessions
  WHERE requester_id = v_uid
    AND created_at > now() - interval '1 hour';
  IF v_recent >= 20 THEN
    RAISE EXCEPTION 'Too many proposals right now. Please wait before trying again.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_provider) THEN
    RAISE EXCEPTION 'That member no longer exists' USING ERRCODE = '23503';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_provider AND flagged) THEN
    RAISE EXCEPTION 'That member is not available for proposals' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id = v_uid AND b.blocked_id = p_provider)
       OR (b.blocker_id = p_provider AND b.blocked_id = v_uid)
  ) THEN
    RAISE EXCEPTION 'You cannot propose a session with this member' USING ERRCODE = '42501';
  END IF;

  IF p_teach_tag_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.user_skills us
    WHERE us.user_id = v_uid AND us.tag_id = p_teach_tag_id AND us.type = 'OFFERED'
  ) THEN
    RAISE EXCEPTION 'You can only offer to teach a skill you have listed' USING ERRCODE = '22023';
  END IF;
  IF p_learn_tag_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.user_skills us
    WHERE us.user_id = p_provider AND us.tag_id = p_learn_tag_id AND us.type = 'OFFERED'
  ) THEN
    RAISE EXCEPTION 'Your partner does not offer that skill' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.sessions (
    requester_id, provider_id, status, scheduled_at, duration_minutes,
    teach_tag_id, learn_tag_id, proposal_message
  ) VALUES (
    v_uid, p_provider, 'PENDING', p_scheduled_at, p_duration_minutes,
    p_teach_tag_id, p_learn_tag_id, NULLIF(btrim(coalesce(p_message, '')), '')
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.propose_session(uuid, timestamptz, integer, bigint, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.propose_session(uuid, timestamptz, integer, bigint, bigint, text) TO authenticated, service_role;

-- ------------------------------------------------------------
-- 4. Lightweight report abuse guard
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_reports()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_recent integer;
BEGIN
  SELECT count(*) INTO v_recent
  FROM public.reports
  WHERE reporter_id = NEW.reporter_id
    AND created_at > now() - interval '1 hour';

  IF v_recent >= 5 THEN
    RAISE EXCEPTION 'Too many reports right now. Please wait before trying again.' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reports_rate_limit ON public.reports;
CREATE TRIGGER reports_rate_limit
  BEFORE INSERT ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.limit_reports();

REVOKE EXECUTE ON FUNCTION public.limit_reports() FROM PUBLIC, anon, authenticated;
