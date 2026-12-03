-- ============================================================
-- SkillGRID — 20261203000001_profile_length_limits.sql
--
-- The profile form already caps name at 80 and bio at 500, but the
-- database accepted anything. Stored values longer than the UI can
-- render are what broke the marketplace cards and the detail rail (see
-- the break-ui audit): long names truncate with no way to read them,
-- and long bios push every action below the fold.
--
-- NOT VALID so existing rows are not rejected by the migration; the
-- constraints still apply to every INSERT/UPDATE from now on.
-- ============================================================

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_name_length_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_name_length_check
  CHECK (name IS NULL OR char_length(name) <= 80) NOT VALID;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_bio_length_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_bio_length_check
  CHECK (bio IS NULL OR char_length(bio) <= 500) NOT VALID;

COMMENT ON CONSTRAINT profiles_name_length_check ON public.profiles IS
  'Matches the profile form limit (ProfileForm name maxLength).';

COMMENT ON CONSTRAINT profiles_bio_length_check ON public.profiles IS
  'Matches the profile form limit (ProfileForm bio maxLength).';
