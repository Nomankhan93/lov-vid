-- Add auth guard to deduct_credits and restrict execution
CREATE OR REPLACE FUNCTION public.deduct_credits(_user_id uuid, _cost integer, _reason text, _project_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _updated integer;
  _caller uuid;
BEGIN
  -- Caller identity guard: only the user themselves OR the service role may deduct.
  _caller := auth.uid();
  IF _caller IS NOT NULL AND _caller <> _user_id THEN
    RAISE EXCEPTION 'Unauthorized: caller does not match _user_id';
  END IF;

  IF _cost <= 0 THEN RETURN true; END IF;

  UPDATE public.profiles
     SET credits = credits - _cost
   WHERE user_id = _user_id AND credits >= _cost;

  GET DIAGNOSTICS _updated = ROW_COUNT;
  IF _updated = 0 THEN RETURN false; END IF;

  INSERT INTO public.credit_transactions (user_id, delta, reason, project_id)
  VALUES (_user_id, -_cost, _reason, _project_id);

  RETURN true;
END;
$function$;

-- Defense in depth: revoke direct execution from clients. Edge functions use the
-- service role and remain unaffected.
REVOKE EXECUTE ON FUNCTION public.deduct_credits(uuid, integer, text, uuid) FROM anon, authenticated;