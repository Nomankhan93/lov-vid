
INSERT INTO storage.buckets (id, name, public) VALUES ('voiceovers', 'voiceovers', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read voiceovers" ON storage.objects FOR SELECT USING (bucket_id = 'voiceovers');
CREATE POLICY "Users upload own voiceovers" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'voiceovers' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users update own voiceovers" ON storage.objects FOR UPDATE USING (bucket_id = 'voiceovers' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users delete own voiceovers" ON storage.objects FOR DELETE USING (bucket_id = 'voiceovers' AND auth.uid()::text = (storage.foldername(name))[1]);
