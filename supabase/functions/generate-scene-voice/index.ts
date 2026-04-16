// Generate ElevenLabs voiceover for a single scene and store it in Supabase Storage
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Map our internal voice IDs to real ElevenLabs voice IDs
const VOICE_MAP: Record<string, string> = {
  rachel: "EXAVITQu4vr4xnSDxMaL", // Sarah (warm female)
  adam: "JBFqnCBsd6RMkjVDRZzb",   // George (deep male)
  bella: "XrExE9yKIg1WjnnlVkGX",  // Matilda (crisp female)
  antoni: "TX3LPaxmHKxFdv7VOQHJ", // Liam (friendly male)
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { sceneId } = await req.json();
    if (!sceneId) {
      return new Response(JSON.stringify({ error: "sceneId required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");
    if (!ELEVENLABS_API_KEY) {
      return new Response(JSON.stringify({ error: "ELEVENLABS_API_KEY not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Auth check
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Load scene + project (verify ownership + get voice_id)
    const { data: scene, error: sceneErr } = await admin
      .from("scenes")
      .select("id, project_id, caption_text, projects!inner(user_id, voice_id)")
      .eq("id", sceneId)
      .single();
    if (sceneErr || !scene) throw new Error("Scene not found");
    const project = (scene as any).projects;
    if (project.user_id !== userId) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const elevenVoiceId = VOICE_MAP[project.voice_id] ?? VOICE_MAP.rachel;
    const text = (scene as any).caption_text?.trim();
    if (!text) {
      return new Response(JSON.stringify({ error: "Empty caption" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Call ElevenLabs
    const ttsResp = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${elevenVoiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_turbo_v2_5",
          voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.3, use_speaker_boost: true },
        }),
      }
    );

    if (!ttsResp.ok) {
      const errText = await ttsResp.text();
      console.error("ElevenLabs error", ttsResp.status, errText);
      return new Response(JSON.stringify({ error: `ElevenLabs failed: ${ttsResp.status}` }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const audioBuffer = await ttsResp.arrayBuffer();

    // Upload to storage at userId/projectId/sceneId-timestamp.mp3
    const path = `${userId}/${(scene as any).project_id}/${sceneId}-${Date.now()}.mp3`;
    const { error: upErr } = await admin.storage
      .from("voiceovers")
      .upload(path, audioBuffer, { contentType: "audio/mpeg", upsert: true });
    if (upErr) throw upErr;

    const { data: pub } = admin.storage.from("voiceovers").getPublicUrl(path);
    const voice_url = pub.publicUrl;

    await admin.from("scenes").update({ voice_url }).eq("id", sceneId);

    return new Response(JSON.stringify({ voice_url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("generate-scene-voice error", err);
    return new Response(JSON.stringify({ error: err.message || "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
