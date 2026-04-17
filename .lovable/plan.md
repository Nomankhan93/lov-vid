
## Security Fixes Plan

Two findings to address:

### 1. Credit privilege escalation on `profiles`
Currently any authenticated user can `UPDATE` their own profile row including `credits`, letting them grant themselves unlimited credits.

**Fix:** Replace the UPDATE policy with one that blocks `credits` changes from the client. Postgres RLS doesn't support `OLD`/`NEW` directly in policies, so the standard pattern is a **trigger** that reverts unauthorized column changes, combined with a tightened policy.

```sql
-- Trigger: prevent users from changing protected columns
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Preserve server-controlled fields regardless of what client sent
  NEW.credits := OLD.credits;
  NEW.user_id := OLD.user_id;
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_prevent_escalation
BEFORE UPDATE ON public.profiles
FOR EACH ROW
WHEN (current_setting('role') = 'authenticated')
EXECUTE FUNCTION public.prevent_profile_privilege_escalation();
```

Credit changes already flow through server-side logic (edge functions using the service role key), which bypasses the trigger — so the welcome bonus and edge-function deductions keep working.

### 2. Public bucket listing on `scene-images`, `scene-videos`, `voiceovers`
Buckets are public (good — needed for `<img>`/`<video>` src), but a broad `SELECT` policy on `storage.objects` lets anyone *list* every file. Individual file fetches by URL still work without listing.

**Fix:** Drop any anon/authenticated `SELECT` policy on `storage.objects` for these buckets. Public URLs continue to resolve (that path doesn't require a SELECT policy), but `.list()` calls from clients are blocked. Our app doesn't call `.list()` on these buckets — only generates and reads by URL — so no app code changes needed.

```sql
-- Find and drop overly broad SELECT policies on storage.objects
-- (exact policy names will be checked; typically auto-generated ones like
-- "Public Access" or "Anyone can view")
DROP POLICY IF EXISTS "Public Access" ON storage.objects;
-- (will enumerate and drop only those scoped to our 3 buckets)
```

If a future feature needs listing, we'll add a narrow per-user policy: `bucket_id = 'x' AND (storage.foldername(name))[1] = auth.uid()::text`.

### Files touched
- New SQL migration only. No frontend or edge function code changes.

### Verification after apply
- Try `supabase.from('profiles').update({ credits: 9999 })` from the client → credits stays unchanged.
- Image/video/voice playback in Editor still works (URLs unaffected).
- Re-run security scan → both findings cleared.
