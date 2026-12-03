-- ============================================================
-- SkillGRID — 20261204000001_security_hardening.sql
--
-- Hardens two surfaces found in review:
--   1. get_profile_directory(NULL) returned every profile row to any
--      authenticated caller. Require a bounded id list.
--   2. messages UPDATE policy allowed recipients to mutate any column
--      (WITH CHECK true). Restrict updates to read-receipt fields and
--      make message content/sender/session immutable.
-- ============================================================

-- ------------------------------------------------------------
-- 1. get_profile_directory: require bounded p_ids
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_profile_directory(p_ids uuid[] DEFAULT NULL)
RETURNS TABLE (
  id         uuid,
  name       text,
  bio        text,
  avatar_url text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ids uuid[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;

  v_ids := COALESCE(p_ids, ARRAY[]::uuid[]);
  IF cardinality(v_ids) = 0 THEN
    RETURN;
  END IF;

  IF cardinality(v_ids) > 100 THEN
    RAISE EXCEPTION 'Too many profile ids requested' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT p.id, p.name, p.bio, p.avatar_url, p.created_at
  FROM public.profiles p
  WHERE p.id = ANY (v_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.get_profile_directory(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_profile_directory(uuid[]) TO authenticated, service_role;

-- ------------------------------------------------------------
-- 2. messages: immutable content/sender/session; recipient may only
--    set read receipts on messages they received.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_message_content()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NEW.session_id IS DISTINCT FROM OLD.session_id
     OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
     OR NEW.content IS DISTINCT FROM OLD.content
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Message content is immutable'
      USING ERRCODE = '42501';
  END IF;

  -- Service role / SQL console can maintain rows; authenticated users get
  -- narrow receipt updates only.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF v_uid = OLD.sender_id THEN
    RAISE EXCEPTION 'Senders cannot edit message receipts'
      USING ERRCODE = '42501';
  END IF;

  -- Recipient may only move receipts forward (null -> timestamp).
  IF NEW.read_at IS DISTINCT FROM OLD.read_at THEN
    IF OLD.read_at IS NOT NULL OR NEW.read_at IS NULL THEN
      RAISE EXCEPTION 'Read receipts cannot be cleared or rewritten'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.delivered_at IS DISTINCT FROM OLD.delivered_at THEN
    IF OLD.delivered_at IS NOT NULL OR NEW.delivered_at IS NULL THEN
      RAISE EXCEPTION 'Delivery receipts cannot be cleared or rewritten'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS messages_protect_content ON public.messages;
CREATE TRIGGER messages_protect_content
  BEFORE UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_message_content();

REVOKE EXECUTE ON FUNCTION public.protect_message_content() FROM PUBLIC, anon, authenticated;

-- Replace overly-broad recipient update policy. WITH CHECK now requires the
-- row still belong to the same session/sender/content; the trigger above is
-- the final guard.
DROP POLICY IF EXISTS messages_update_recipient ON public.messages;
CREATE POLICY messages_update_recipient
  ON public.messages FOR UPDATE
  TO authenticated
  USING (
    sender_id <> (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_id
        AND (s.requester_id = (select auth.uid()) OR s.provider_id = (select auth.uid()))
    )
  )
  WITH CHECK (
    sender_id <> (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_id
        AND (s.requester_id = (select auth.uid()) OR s.provider_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS messages_update_sender ON public.messages;
-- Senders have no legitimate update path after insert.
