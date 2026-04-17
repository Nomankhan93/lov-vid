// Generate a short video clip from a scene image using Runway (premium) or Fal (fast)
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runwayImageToVideo(imageUrl: string, promptText: string, aspect: string): Promise<string> {
  const RUNWAY_API_KEY = Deno.env.get("RUNWAY_API_KEY");
  if (!RUNWAY_API_KEY) throw new Error("Runway not configured");
  const ratio = aspect === "9:16" ? "768:1280" : aspect === "1:1" ? "960:960" : "1280:768";

  const createResp = await fetch("https://api.dev.runwayml.com/v1/image_to_video", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RUNWAY_API_KEY}`,
      "Content-Type": "application/json",
      "X-Runway-Version": "2024-11-06",
    },
    body: JSON.stringify({
      model: "gen3a_turbo",
      promptImage: imageUrl,
      promptText: promptText.slice(0, 512),
      duration: 5,
      ratio,
    }),
  });
  if (!createResp.ok) {
    const t = await createResp.text();
    throw new Error(`Runway create ${createResp.status}: ${t}`);
  }
  const { id: taskId } = await createResp.json();

  // Poll for completion (up to ~3 min)
  for (let i = 0; i < 60; i++) {
    await sleep(3000);
    const stat = await fetch(`https://api.dev.runwayml.com/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${RUNWAY_API_KEY}`, "X-Runway-Version": "2024-11-06" },
    });
    if (!stat.ok) continue;
    const data = await stat.json();
    if (data.status === "SUCCEEDED" && data.output?.[0]) return data.output[0];
    if (data.status === "FAILED") throw new Error(`Runway task failed: ${data.failure ?? "unknown"}`);
  }
  throw new Error("Runway timeout");
}

async function falImageToVideo(imageUrl: string, promptText: string): Promise<string> {
  const FAL_AI_API_KEY = Deno.env.get("FAL_AI_API_KEY");
  if (!FAL_AI_API_KEY) throw new Error("Fal not configured");
  // Submit
  const submit = await fetch("https://queue.fal.run/fal-ai/ltx-video/image-to-video", {
    method: "POST",
    headers: { Authorization: `Key ${FAL_AI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ image_url: imageUrl, prompt: promptText.slice(0, 512), num_frames: 121 }),
  });
  if (!submit.ok) {
    const t = await submit.text();
    throw new Error(`Fal submit ${submit.status}: ${t}`);
  }
  const { request_id, status_url, response_url } = await submit.json();
  const statusUrl = status_url ?? `https://queue.fal.run/fal-ai/ltx-video/requests/${request_id}/status`;
  const respUrl = response_url ?? `https://queue.fal.run/fal-ai/ltx-video/requests/${request_id}`;

  for (let i = 0; i < 60; i++) {
    await sleep(2500);
    const s = await fetch(statusUrl, { headers: { Authorization: `Key ${FAL_AI_API_KEY}` } });
    if (!s.ok) continue;
    const sd = await s.json();
    if (sd.status === "COMPLETED") {
      const r = await fetch(respUrl, { headers: { Authorization: `Key ${FAL_AI_API_KEY}` } });
      const rd = await r.json();
      if (rd.video?.url) return rd.video.url;
      throw new Error("No video URL in Fal response");
    }
    if (sd.status === "FAILED") throw new Error("Fal task failed");
  }
  throw new Error("Fal timeout");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { sceneId, model } = await req.json();
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const userId = userData.user.id;

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Fetch + verify ownership BEFORE deducting credits
    const { data: scene, error: sceneErr } = await admin
      .from("scenes")
      .select("*, project:projects(user_id, aspect_ratio, quality_tier)")
      .eq("id", sceneId)
      .maybeSingle();
    if (sceneErr || !scene) {
      return new Response(JSON.stringify({ error: "Scene not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const proj = (scene as any).project;
    if (proj.user_id !== userId) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!scene.image_url) {
      return new Response(JSON.stringify({ error: "Scene has no image yet" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const VIDEO_COST = 30;
    const { data: ok, error: deductErr } = await admin.rpc("deduct_credits", {
      _user_id: userId, _cost: VIDEO_COST, _reason: "generate-scene-video",
    });
    if (deductErr) { console.error("deduct_credits", deductErr); throw new Error("INTERNAL"); }
    if (!ok) {
      return new Response(JSON.stringify({ error: "Insufficient credits" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const aspect = proj.aspect_ratio ?? "16:9";
    const tier = proj.quality_tier ?? "balanced";
    const promptText = scene.image_prompt ?? scene.caption_text ?? "Cinematic motion";

    const useRunway = model ? model === "runway" : (tier === "premium");
    let videoUrl: string;
    let renderModel = "";
    try {
      if (useRunway) {
        videoUrl = await runwayImageToVideo(scene.image_url, promptText, aspect);
        renderModel = "runway-gen3a-turbo";
      } else {
        videoUrl = await falImageToVideo(scene.image_url, promptText);
        renderModel = "fal-ltx-video";
      }
    } catch (e) {
      console.warn("Primary video gen failed, trying fallback:", (e as Error).message);
      videoUrl = await falImageToVideo(scene.image_url, promptText);
      renderModel = "fal-ltx-video";
    }

    // Download and store in our bucket so URL is stable
    const vidResp = await fetch(videoUrl);
    if (!vidResp.ok) throw new Error("Failed to download generated video");
    const vidBytes = new Uint8Array(await vidResp.arrayBuffer());
    const path = `${userId}/${(scene as any).project_id}/${sceneId}.mp4`;
    const { error: upErr } = await admin.storage.from("scene-videos").upload(path, vidBytes, {
      contentType: "video/mp4",
      upsert: true,
    });
    if (upErr) throw upErr;
    const { data: signed, error: signErr } = await admin.storage.from("scene-videos").createSignedUrl(path, 60 * 60 * 24 * 365);
    if (signErr || !signed) throw signErr ?? new Error("Failed to sign URL");
    const finalUrl = signed.signedUrl;

    await admin.from("scenes").update({ video_url: finalUrl, render_model: renderModel }).eq("id", sceneId);

    return new Response(JSON.stringify({ video_url: finalUrl, model: renderModel }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("generate-scene-video error", err);
    return new Response(JSON.stringify({ error: "Video generation failed. Please try again." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
