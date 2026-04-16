
ALTER TABLE public.scenes ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE public.scenes ADD COLUMN IF NOT EXISTS render_model TEXT;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS quality_tier TEXT NOT NULL DEFAULT 'balanced';

INSERT INTO storage.buckets (id, name, public) VALUES ('scene-images', 'scene-images', true) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('scene-videos', 'scene-videos', true) ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Scene images are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'scene-images');

CREATE POLICY "Users can upload to own scene-images folder"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'scene-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can update own scene-images"
ON storage.objects FOR UPDATE
USING (bucket_id = 'scene-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own scene-images"
ON storage.objects FOR DELETE
USING (bucket_id = 'scene-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Scene videos are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'scene-videos');

CREATE POLICY "Users can upload to own scene-videos folder"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'scene-videos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can update own scene-videos"
ON storage.objects FOR UPDATE
USING (bucket_id = 'scene-videos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own scene-videos"
ON storage.objects FOR DELETE
USING (bucket_id = 'scene-videos' AND auth.uid()::text = (storage.foldername(name))[1]);
