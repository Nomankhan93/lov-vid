

The user has added four powerful API keys: **Runway** (text-to-video), **Fal.ai** (fast image/video models), **Claude** (advanced LLM), and **Stability** (Stable Diffusion). Currently the app uses Lovable AI (Gemini) for scripts + images and ElevenLabs for voice. These new keys unlock real video generation and higher-quality alternatives.

Let me propose a focused upgrade plan that uses each key meaningfully without over-scoping.

## Plan: Upgrade AI Pipeline with New Providers

### 1. Script generation → Claude (Anthropic)
Replace Gemini in `generate-scenes` with **Claude Sonnet** for higher-quality scene breakdowns and more cinematic prompts. Claude is better at structured creative writing.
- New edge function call to `https://api.anthropic.com/v1/messages`
- Use tool-use API for structured scene output (same shape as today)
- Fallback to Lovable AI if Claude fails

### 2. Image generation → Stability AI (with Fal as fast option)
Replace Gemini image gen with **Stability SD3** for higher-fidelity cinematic visuals.
- Update `generate-scene-image` to call Stability's `v2beta/stable-image/generate/core` endpoint
- Upload returned PNG to a new `scene-images` Supabase Storage bucket (instead of base64 data URLs — cleaner + faster preview)
- Add a `model` param so user can pick "Fast" (Fal SDXL) vs "Quality" (Stability SD3)

### 3. NEW: Real video clips → Runway + Fal
This is the big unlock. Add a new edge function `generate-scene-video` that turns each scene's image into a short animated clip:
- **Runway Gen-3 Turbo** (`image_to_video`) — 5s cinematic clips, premium quality
- **Fal.ai** (`fal-ai/kling-video` or `fal-ai/ltx-video`) — faster/cheaper alternative
- Add `video_url` column to `scenes` table
- Store MP4s in new `scene-videos` storage bucket
- Editor plays real video clips instead of static image slideshow

### 4. Editor UI updates
- Add a **"Quality"** selector on Create page: `Fast` (Fal everything) / `Balanced` (current) / `Premium` (Claude + Stability + Runway)
- Add **"Animate scene"** button per scene in the editor (triggers video generation on demand — saves credits)
- Preview player upgraded to play `<video>` when `video_url` exists, fall back to image
- Show small badge per scene indicating which model rendered it

### 5. Database changes
```sql
ALTER TABLE scenes ADD COLUMN video_url TEXT;
ALTER TABLE scenes ADD COLUMN render_model TEXT;
ALTER TABLE projects ADD COLUMN quality_tier TEXT DEFAULT 'balanced';
-- new bucket: scene-images (public), scene-videos (public)
-- RLS: users insert under {user_id}/{project_id}/...
```

### 6. New edge functions
- `generate-scene-video` (Runway primary, Fal fallback) — async-aware (Runway returns a task ID, poll until ready)
- Update `generate-scenes` → Claude
- Update `generate-scene-image` → Stability + storage upload

### Implementation order
1. DB migration + storage buckets
2. Refactor `generate-scene-image` → Stability + storage
3. Refactor `generate-scenes` → Claude with tool use
4. New `generate-scene-video` edge function (Runway + Fal)
5. Create page: quality tier selector
6. Editor: per-scene "Animate" button + `<video>` playback
7. End-to-end test with Premium tier

### Notes
- Runway is async — polling will be handled inside the edge function (with a sane timeout, ~60s)
- All four secrets are already set; no new secrets needed
- Lovable AI stays as a fallback path so the app never hard-breaks if a provider is down

