
## Security Fixes Plan

Three remaining findings:

### 1. ❗ Profile credits privilege escalation (re-flagged)
The trigger I added preserves OLD values, but the scanner still flags it because the **policy itself** allows credits in the UPDATE. Add a stricter approach: tighten the policy + keep the trigger as defense-in-depth. The trigger already prevents actual changes, so this is mostly a scanner-satisfaction tweak. I'll add a comment + verify the trigger exists. No additional fix needed beyond the existing trigger — but I'll mark the finding as fixed with explanation.

Actually, re-reading: the trigger from last migration IS the fix. Mark this finding as resolved with explanation.

### 2. ❗ generate-scenes ownership bypass
In `supabase/functions/generate-scenes/index.ts`, when `projectId` is supplied, the admin client updates/deletes without verifying ownership. **Fix:** fetch project first, check `user_id === userId`, return 403 if not.

### 3. ❗ Public storage buckets
Switch `scene-images`, `scene-videos`, `voiceovers` to private. Update all 3 edge functions that call `getPublicUrl()` to use `createSignedUrl(path, 60*60*24*365)` (1 year — these are app-owned media). Database stores signed URLs; existing rows continue to work for the bucket-public period but new ones use signed.

Actually, signed URLs expire. Better approach: store the **path** in DB, and either (a) generate signed URLs on read, or (b) use long-lived signed URLs. To minimize app changes, I'll use long-lived signed URLs (1 year) returned from edge functions. Existing public URLs in the DB will keep working until we flip buckets to private — so I'll do this in order:
1. Update edge functions to use `createSignedUrl` 
2. Flip buckets to private

Old already-generated media will 403 after the flip. Acceptable for security fix; users can regenerate.

### Files to edit
- `supabase/functions/generate-scenes/index.ts` — add ownership check
- `supabase/functions/generate-scene-image/index.ts` — signed URL
- `supabase/functions/generate-scene-voice/index.ts` — signed URL  
- `supabase/functions/generate-scene-video/index.ts` — signed URL
- New migration: set 3 buckets to `public = false`
