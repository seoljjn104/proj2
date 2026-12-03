-- ============================================================
-- SkillGRID — 20261204000003_search_indexes_and_message_guard.sql
--
-- Additive scaling/safety pass:
--   1. Trigram indexes for marketplace/profile search paths.
--   2. Lightweight message send rate guard.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Profile text search used by marketplace feed.
CREATE INDEX IF NOT EXISTS idx_profiles_name_trgm
  ON public.profiles USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_bio_trgm
  ON public.profiles USING gin (bio gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_headline_trgm
  ON public.profiles USING gin (headline gin_trgm_ops);

-- Skill tag name search/filtering.
CREATE INDEX IF NOT EXISTS idx_skill_tags_name_trgm
  ON public.skill_tags USING gin (name gin_trgm_ops);

-- Common feed filter.
CREATE INDEX IF NOT EXISTS idx_profiles_session_format
  ON public.profiles (session_format);

-- ------------------------------------------------------------
-- Lightweight message abuse guard
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_messages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_recent integer;
BEGIN
  SELECT count(*) INTO v_recent
  FROM public.messages
  WHERE sender_id = NEW.sender_id
    AND created_at > now() - interval '1 minute';

  IF v_recent >= 30 THEN
    RAISE EXCEPTION 'You are sending messages too quickly. Please wait a moment.' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS messages_rate_limit ON public.messages;
CREATE TRIGGER messages_rate_limit
  BEFORE INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.limit_messages();

REVOKE EXECUTE ON FUNCTION public.limit_messages() FROM PUBLIC, anon, authenticated;
