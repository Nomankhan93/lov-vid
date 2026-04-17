// Generate scene image — uses Stability (quality), Fal.ai (fast), or Lovable AI (fallback)
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function aspectToSize(aspect: string): { width: number; height: number; falRatio: string; stabilityRatio: string } {
  if (aspect === "9:16") return { width: 768, height: 1344, falRatio: "9:16", stabilityRatio: "9:16" };
  if (aspect === "1:1") return { width: 1024, height: 1024, falRatio: "1:1", stabilityRatio: "1:1" };
  return { width: 1344, height: 768, falRatio: "16:9", stabilityRatio: "16:9" };
}

async function generateWithStability(prompt: string, aspect: string): Promise<Uint8Array> {
  const STABILITY_API_KEY = Deno.env.get("STABILITY_API_KEY");
  if (!STABILITY_API_KEY) throw new Error("Stability not configured");
  const { stabilityRatio } = aspectToSize(aspect);
  const form = new FormData();
  form.append("prompt", prompt);
  form.append("output_format", "png");
  form.append("aspect_ratio", stabilityRatio);
  // Use the "core" endpoint — more permissive and doesn't require model param
  const resp = await fetch("https://api.stability.ai/v2beta/stable-image/generate/core", {
    method: "POST",
    headers: { Authorization: `Bearer ${STABILITY_API_KEY}`, Accept: "image/*" },
    body: form,
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Stability ${resp.status}: ${t}`);
  }
  return new Uint8Array(await resp.arrayBuffer());
}

async function generateWithFal(prompt: string, aspect: string): Promise<Uint8Array> {
  const FAL_AI_API_KEY = Deno.env.get("FAL_AI_API_KEY");
  if (!FAL_AI_API_KEY) throw new Error("Fal not configured");
  const sizeMap: Record<string, string> = { "16:9": "landscape_16_9", "9:16": "portrait_16_9", "1:1": "square_hd" };
  const resp = await fetch("https://fal.run/fal-ai/flux/schnell", {
    method: "POST",
    headers: { Authorization: `Key ${FAL_AI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, image_size: sizeMap[aspect] ?? "landscape_16_9", num_images: 1, enable_safety_checker: true }),
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Fal ${resp.status}: ${t}`);
  }
  const data = await resp.json();
  const imgUrl = data.images?.[0]?.url;
  if (!imgUrl) throw new Error("No image URL from Fal");
  const imgResp = await fetch(imgUrl);
  return new Uint8Array(await imgResp.arrayBuffer());
}

async function generateWithLovable(prompt: string): Promise<Uint8Array> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
  const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-image",
      messages: [{ role: "user", content: `Cinematic, high-quality, no text. ${prompt}` }],
      modalities: ["image", "text"],
    }),
  });
  if (!aiResp.ok) throw new Error(`Lovable image ${aiResp.status}`);
  const data = await aiResp.json();
  const dataUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!dataUrl) throw new Error("No image in response");
  const base64 = dataUrl.split(",")[1];
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { sceneId } = await req.json();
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

    const IMAGE_COST = 10;
    const { data: ok, error: deductErr } = await admin.rpc("deduct_credits", {
      _user_id: userId, _cost: IMAGE_COST, _reason: "generate-scene-image",
    });
    if (deductErr) { console.error("deduct_credits", deductErr); throw new Error("INTERNAL"); }
    if (!ok) {
      return new Response(JSON.stringify({ error: "Insufficient credits" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const aspect = proj.aspect_ratio ?? "16:9";
    const tier = proj.quality_tier ?? "balanced";
    const prompt = `Cinematic, high-quality, no text, ${aspect} aspect. ${scene.image_prompt}`;

    let bytes: Uint8Array;
    let model = "";
    try {
      if (tier === "fast") {
        bytes = await generateWithFal(prompt, aspect);
        model = "fal-flux-schnell";
      } else if (tier === "premium") {
        bytes = await generateWithStability(prompt, aspect);
        model = "stability-sd3.5";
      } else {
        // balanced: try Stability first, then Fal, then Lovable
        try { bytes = await generateWithStability(prompt, aspect); model = "stability-sd3.5"; }
        catch { try { bytes = await generateWithFal(prompt, aspect); model = "fal-flux-schnell"; }
        catch { bytes = await generateWithLovable(prompt); model = "lovable-gemini"; } }
      }
    } catch (e) {
      console.warn("Primary image gen failed, trying Lovable fallback:", (e as Error).message);
      bytes = await generateWithLovable(prompt);
      model = "lovable-gemini";
    }

    const path = `${userId}/${(scene as any).project_id}/${sceneId}.png`;
    const { error: upErr } = await admin.storage.from("scene-images").upload(path, bytes, {
      contentType: "image/png",
      upsert: true,
    });
    if (upErr) throw upErr;

    const { data: signed, error: signErr } = await admin.storage.from("scene-images").createSignedUrl(path, 60 * 60 * 24 * 365);
    if (signErr || !signed) throw signErr ?? new Error("Failed to sign URL");
    const imageUrl = signed.signedUrl;

    await admin.from("scenes").update({ image_url: imageUrl, render_model: model }).eq("id", sceneId);

    if (scene.order_index === 0) {
      await admin.from("projects").update({ thumbnail_url: imageUrl }).eq("id", scene.project_id);
    }

    return new Response(JSON.stringify({ imageUrl, model }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("generate-scene-image error", err);
    return new Response(JSON.stringify({ error: "Image generation failed. Please try again." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
