-- 1. Lock down credit_transactions: only service role can write (default already, but make explicit deny for authenticated)
CREATE POLICY "Block client inserts on credit_transactions"
  ON public.credit_transactions FOR INSERT TO authenticated
  WITH CHECK (false);

CREATE POLICY "Block client updates on credit_transactions"
  ON public.credit_transactions FOR UPDATE TO authenticated
  USING (false);

CREATE POLICY "Block client deletes on credit_transactions"
  ON public.credit_transactions FOR DELETE TO authenticated
  USING (false);

-- 2. Owner-scoped SELECT policies on the three private buckets so users can read their own files via the API if needed
CREATE POLICY "Users read own scene-images"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'scene-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users read own scene-videos"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'scene-videos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users read own voiceovers"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'voiceovers' AND auth.uid()::text = (storage.foldername(name))[1]);

-- 3. Atomic credit deduction function - returns true if successful, false if insufficient credits
CREATE OR REPLACE FUNCTION public.deduct_credits(_user_id uuid, _cost integer, _reason text, _project_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _updated integer;
BEGIN
  IF _cost <= 0 THEN RETURN true; END IF;

  -- Atomic conditional update: only succeeds if user has enough credits.
  -- Bypasses the prevent_profile_privilege_escalation trigger because SECURITY DEFINER
  -- runs as the function owner (postgres), not 'authenticated'.
  UPDATE public.profiles
     SET credits = credits - _cost
   WHERE user_id = _user_id AND credits >= _cost;

  GET DIAGNOSTICS _updated = ROW_COUNT;
  IF _updated = 0 THEN RETURN false; END IF;

  INSERT INTO public.credit_transactions (user_id, delta, reason, project_id)
  VALUES (_user_id, -_cost, _reason, _project_id);

  RETURN true;
END;
$$;

-- The trigger preserves OLD.credits when role is 'authenticated'. Our SECURITY DEFINER
-- function runs as postgres so the WHEN clause won't match -> credits update goes through.
-- But to be safe, recreate the trigger to only fire for non-superuser roles other than postgres.
DROP TRIGGER IF EXISTS profiles_prevent_escalation ON public.profiles;
CREATE TRIGGER profiles_prevent_escalation
BEFORE UPDATE ON public.profiles
FOR EACH ROW
WHEN (current_user <> 'postgres' AND current_user <> 'supabase_admin')
EXECUTE FUNCTION public.prevent_profile_privilege_escalation();