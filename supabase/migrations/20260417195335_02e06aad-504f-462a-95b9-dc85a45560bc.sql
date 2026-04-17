-- Flip media buckets to private. Signed URLs (created server-side with service role)
-- continue to work without any storage.objects SELECT policy.
UPDATE storage.buckets SET public = false WHERE id IN ('scene-images', 'scene-videos', 'voiceovers');