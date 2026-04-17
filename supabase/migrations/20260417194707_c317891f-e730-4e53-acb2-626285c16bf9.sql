-- 1. Prevent profile privilege escalation
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.credits := OLD.credits;
  NEW.user_id := OLD.user_id;
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_prevent_escalation ON public.profiles;
CREATE TRIGGER profiles_prevent_escalation
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 2. Drop broad public-listing SELECT policies on storage buckets.
-- Public URL fetches still work without these.
DROP POLICY IF EXISTS "Public read voiceovers" ON storage.objects;
DROP POLICY IF EXISTS "Scene images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Scene videos are publicly accessible" ON storage.objects;