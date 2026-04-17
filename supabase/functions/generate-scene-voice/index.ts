// Generate voiceover for a single scene using Lovable AI (Gemini TTS) and store it in Supabase Storage
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { encode as base64Encode } from "https://deno.land/std@0.168.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Map our internal voice IDs to Gemini prebuilt voices
const VOICE_MAP: Record<string, string> = {
  rachel: "Aoede",   // warm female
  bella: "Kore",     // crisp female
  adam: "Charon",    // deep male
  antoni: "Puck",    // friendly male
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
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY not configured" }), {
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

    // Fetch + verify ownership BEFORE deducting credits
    const { data: scene, error: sceneErr } = await admin
      .from("scenes")
      .select("id, project_id, caption_text, projects!inner(user_id, voice_id)")
      .eq("id", sceneId)
      .single();
    if (sceneErr || !scene) {
      return new Response(JSON.stringify({ error: "Scene not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const project = (scene as any).projects;
    if (project.user_id !== userId) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const VOICE_COST = 5;
    const { data: ok, error: deductErr } = await admin.rpc("deduct_credits", {
      _user_id: userId, _cost: VOICE_COST, _reason: "generate-scene-voice",
    });
    if (deductErr) { console.error("deduct_credits", deductErr); throw new Error("INTERNAL"); }
    if (!ok) {
      return new Response(JSON.stringify({ error: "Insufficient credits" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const voiceName = VOICE_MAP[project.voice_id] ?? "Aoede";
    const text = (scene as any).caption_text?.trim();
    if (!text) {
      return new Response(JSON.stringify({ error: "Empty caption" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Lovable AI Gemini TTS
    const ttsResp = await fetch("https://ai.gateway.lovable.dev/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-preview-tts",
        input: text,
        voice: voiceName,
        response_format: "mp3",
      }),
    });

    if (!ttsResp.ok) {
      const errText = await ttsResp.text();
      console.error("Lovable AI TTS error", ttsResp.status, errText);
      return new Response(JSON.stringify({ error: `TTS failed: ${ttsResp.status}` }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const audioBuffer = await ttsResp.arrayBuffer();

    const path = `${userId}/${(scene as any).project_id}/${sceneId}-${Date.now()}.mp3`;
    const { error: upErr } = await admin.storage
      .from("voiceovers")
      .upload(path, audioBuffer, { contentType: "audio/mpeg", upsert: true });
    if (upErr) throw upErr;

    const { data: signed, error: signErr } = await admin.storage.from("voiceovers").createSignedUrl(path, 60 * 60 * 24 * 365);
    if (signErr || !signed) throw signErr ?? new Error("Failed to sign URL");
    const voice_url = signed.signedUrl;

    await admin.from("scenes").update({ voice_url }).eq("id", sceneId);

    return new Response(JSON.stringify({ voice_url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("generate-scene-voice error", err);
    return new Response(JSON.stringify({ error: "Voice generation failed. Please try again." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
