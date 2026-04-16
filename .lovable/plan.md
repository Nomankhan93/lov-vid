

# AI Video Generator — MVP Plan

A focused MVP for a Pictory/InVideo-style AI video tool. We'll build the **Text/Script to Video** flow end-to-end with a polished SaaS UI and mocked AI services, so the full UX works today and real APIs can be plugged in later.

## What we're building (MVP scope)

**The core flow:** User types a prompt or paste a script → AI breaks it into scenes → app generates voiceover, captions, visuals per scene → preview in a player → export.

Out of scope for MVP (kept in architecture, added later): real Runway/Pika video gen, Stripe billing, S3 uploads, team collaboration, 4K render farm.

## App structure

**Public**
- **Landing page** — hero, "how it works", sample videos, CTA → sign up
- **Auth** — email/password sign-up & sign-in (Lovable Cloud)

**Authenticated (SaaS dashboard layout with sidebar)**
- **Dashboard** — recent projects, credit balance, "New Video" button, quick templates
- **Create Video** — main creation flow:
  1. *Input step* — paste script OR enter prompt + choose tone/length/aspect ratio (16:9, 9:16, 1:1)
  2. *Generating step* — animated progress (script → scenes → voiceover → visuals → assembly)
  3. *Editor step* — scene-by-scene timeline, edit text, swap images, change voice, regenerate any scene
- **Project Editor** — timeline view, preview player, scene panel, voice/music/caption controls, export button
- **Templates** — gallery of starter templates (YouTube short, product promo, explainer, news recap, social ad)
- **My Videos** — grid of past projects with status badges (draft, rendering, ready)
- **Settings** — profile, credit usage history, voice preferences

## Key UI components

- Sidebar nav with logo, nav items, credit meter at bottom
- Scene card (thumbnail, caption text, duration, voice waveform, edit/regenerate buttons)
- Timeline strip (horizontal scene blocks, drag to reorder)
- Preview player (play/pause, scrubber, current scene highlight)
- Voice picker (cards with name, language, accent, sample play button)
- Music picker (genre tabs, track list with waveform preview)
- Caption style picker (font, position, color, animation presets)
- Export modal (format: YouTube/TikTok/Reels, quality, download button)
- Credit cost preview before generation

## Mock AI behavior (so the app feels real)

Since you don't have API keys yet, we'll use **Lovable AI** (free, built-in) for what it can do, and mock the rest with realistic delays and placeholder assets:

| Capability | MVP implementation |
|---|---|
| Script generation from prompt | **Real** — Lovable AI (Gemini) |
| Scene breakdown + caption text | **Real** — Lovable AI structured output |
| Voiceover | **Mocked** — uses browser SpeechSynthesis or silent placeholder audio, with a "Connect ElevenLabs" upsell |
| Scene visuals | **Real** — Lovable AI image generation (Gemini Nano Banana) per scene |
| Background music | **Mocked** — pick from 4-5 royalty-free tracks bundled in the app |
| Captions | **Real** — generated alongside scenes, styled with CSS |
| Final video render | **Mocked** — preview plays as a slideshow + audio in-browser; "Export MP4" shows realistic progress and downloads a placeholder for now |

This lets every screen, button, and flow work end-to-end. Swapping mocks for real APIs later is just edge-function changes.

## Data model (Lovable Cloud)

- `profiles` — user info, credit balance
- `projects` — title, prompt, status, aspect ratio, created_at, owner
- `scenes` — project_id, order, caption_text, image_url, voice_url, duration
- `templates` — preset starting points
- `credit_transactions` — log of credit spend/grants
- RLS policies so users only see their own projects

## Design direction

Modern SaaS, **dark mode by default** with a vibrant accent (electric violet/cyan gradient). Inspired by Runway, Linear, and Vercel — lots of negative space, smooth micro-interactions, glassy panels, gradient borders on key CTAs. Inter for UI, JetBrains Mono for any code/credit numbers. All design tokens defined in `index.css` so we can re-skin instantly.

## Unique features I'll bake in (vs competitors)

1. **One-click "Make it viral"** — re-generates the script with a hook-first structure proven for short-form
2. **Auto-aspect remix** — generate once, get YouTube/TikTok/Reels versions in one click
3. **Scene-level regen** — don't like one scene? Regenerate just that one without redoing the whole video
4. **Credit preview** — see exactly what each action costs before you click

## Build order (after you approve)

1. Set up Lovable Cloud + auth + database schema
2. Landing page + auth flow
3. Dashboard shell with sidebar navigation
4. "New Video" creation flow (input → AI script + scenes → editor)
5. Scene editor with regenerate, voice picker, music picker, caption styles
6. Templates gallery + My Videos page
7. Mock export flow with progress UI
8. Polish: empty states, loading skeletons, toasts, mobile-responsive sidebar

After MVP approval and testing, we can layer in: real ElevenLabs, real video rendering (server-side via Remotion or external API), Stripe billing, team workspaces.

