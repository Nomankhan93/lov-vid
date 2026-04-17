// Generate scenes from a prompt or script — uses Claude (premium/balanced) or Lovable AI (fast/fallback)
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const sceneSchema = {
  type: "object",
  properties: {
    title: { type: "string", description: "Catchy short title for the video" },
    scenes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          caption: { type: "string", description: "On-screen text / narration sentence (max 90 chars)" },
          image_prompt: { type: "string", description: "Detailed cinematic visual prompt" },
          duration: { type: "number", description: "Seconds, 3-6" },
        },
        required: ["caption", "image_prompt", "duration"],
      },
    },
  },
  required: ["title", "scenes"],
};

async function callClaude(systemPrompt: string, userMessage: string) {
  const CLAUDE_API_KEY = Deno.env.get("CLAUDE_API_KEY");
  if (!CLAUDE_API_KEY) throw new Error("Claude not configured");

  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": CLAUDE_API_KEY,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 2048,
      system: systemPrompt,
      tools: [{ name: "create_scenes", description: "Return the structured scene list", input_schema: sceneSchema }],
      tool_choice: { type: "tool", name: "create_scenes" },
      messages: [{ role: "user", content: userMessage }],
    }),
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Claude error ${resp.status}: ${t}`);
  }
  const data = await resp.json();
  const toolUse = data.content?.find((c: any) => c.type === "tool_use");
  if (!toolUse) throw new Error("No tool_use in Claude response");
  return toolUse.input;
}

async function callLovable(systemPrompt: string, userMessage: string) {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
  const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
      tools: [{
        type: "function",
        function: { name: "create_scenes", description: "Return the structured scene list", parameters: sceneSchema },
      }],
      tool_choice: { type: "function", function: { name: "create_scenes" } },
    }),
  });
  if (!aiResp.ok) {
    const t = await aiResp.text();
    if (aiResp.status === 429) throw new Error("RATE_LIMIT");
    if (aiResp.status === 402) throw new Error("CREDITS");
    throw new Error(`Lovable AI error: ${t}`);
  }
  const data = await aiResp.json();
  const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
  return JSON.parse(toolCall.function.arguments);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { prompt, script, aspectRatio = "16:9", tone = "engaging", projectId, qualityTier = "balanced" } = await req.json();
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
    const SCENES_COST = 5;
    const { data: ok, error: deductErr } = await admin.rpc("deduct_credits", {
      _user_id: userId, _cost: SCENES_COST, _reason: "generate-scenes", _project_id: projectId ?? null,
    });
    if (deductErr) { console.error("deduct_credits", deductErr); throw new Error("INTERNAL"); }
    if (!ok) {
      return new Response(JSON.stringify({ error: "Insufficient credits" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const systemPrompt = `You are a professional short-form video script director. Break a topic or script into 4-8 cinematic scenes. Each scene = a single sentence caption (under 90 chars) and a vivid visual prompt for an image generator (no text in image, cinematic, ${aspectRatio} aspect). Tone: ${tone}.`;
    const userMessage = script ? `Break this script into scenes:\n\n${script}` : `Create a video about: ${prompt}`;

    let result;
    const useClaude = qualityTier === "premium" || qualityTier === "balanced";
    if (useClaude) {
      try {
        result = await callClaude(systemPrompt, userMessage);
      } catch (e) {
        console.warn("Claude failed, falling back to Lovable AI:", (e as Error).message);
        result = await callLovable(systemPrompt, userMessage);
      }
    } else {
      result = await callLovable(systemPrompt, userMessage);
    }

    const { title, scenes } = result;

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    let pid = projectId;
    if (!pid) {
      const { data: project, error: projErr } = await admin
        .from("projects")
        .insert({
          user_id: userId,
          title,
          prompt: prompt ?? null,
          script: script ?? null,
          status: "generating",
          aspect_ratio: aspectRatio,
          quality_tier: qualityTier,
        })
        .select()
        .single();
      if (projErr) throw projErr;
      pid = project.id;
    } else {
      // Verify ownership before mutating an existing project
      const { data: existing, error: ownErr } = await admin
        .from("projects").select("user_id").eq("id", pid).maybeSingle();
      if (ownErr || !existing || existing.user_id !== userId) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      await admin.from("projects").update({ title, status: "generating", aspect_ratio: aspectRatio, quality_tier: qualityTier }).eq("id", pid);
      await admin.from("scenes").delete().eq("project_id", pid);
    }

    const sceneRows = scenes.map((s: any, i: number) => ({
      project_id: pid,
      order_index: i,
      caption_text: s.caption,
      image_prompt: s.image_prompt,
      duration_seconds: s.duration ?? 4,
    }));

    const { data: insertedScenes, error: sceneErr } = await admin.from("scenes").insert(sceneRows).select();
    if (sceneErr) throw sceneErr;

    return new Response(JSON.stringify({ projectId: pid, title, scenes: insertedScenes }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("generate-scenes error", err);
    const msg = err.message === "RATE_LIMIT" ? "Rate limit reached. Please wait a moment."
      : err.message === "CREDITS" ? "Out of AI credits."
      : err.message || "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
