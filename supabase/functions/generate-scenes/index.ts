// Generate scenes from a prompt or script using Lovable AI
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { prompt, script, aspectRatio = "16:9", tone = "engaging", projectId } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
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

    const systemPrompt = `You are a professional short-form video script director. Break a topic or script into 4-8 cinematic scenes. Each scene = a single sentence caption (under 90 chars) and a vivid visual prompt for an image generator (no text in image, cinematic, ${aspectRatio} aspect). Tone: ${tone}.`;

    const userMessage = script
      ? `Break this script into scenes:\n\n${script}`
      : `Create a video about: ${prompt}`;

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
          function: {
            name: "create_scenes",
            description: "Return the structured scene list",
            parameters: {
              type: "object",
              properties: {
                title: { type: "string", description: "Catchy short title for the video" },
                scenes: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      caption: { type: "string", description: "On-screen text / narration sentence (max 90 chars)" },
                      image_prompt: { type: "string", description: "Detailed visual prompt for image generation" },
                      duration: { type: "number", description: "Seconds, 3-6" },
                    },
                    required: ["caption", "image_prompt", "duration"],
                  },
                },
              },
              required: ["title", "scenes"],
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "create_scenes" } },
      }),
    });

    if (!aiResp.ok) {
      const text = await aiResp.text();
      console.error("AI error", aiResp.status, text);
      if (aiResp.status === 429) return new Response(JSON.stringify({ error: "Rate limit reached. Please wait a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (aiResp.status === 402) return new Response(JSON.stringify({ error: "Out of AI credits. Please add credits in Settings." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      throw new Error("AI gateway error");
    }

    const data = await aiResp.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    const args = JSON.parse(toolCall.function.arguments);
    const { title, scenes } = args;

    // Use service role to write the project + scenes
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
        })
        .select()
        .single();
      if (projErr) throw projErr;
      pid = project.id;
    } else {
      await admin.from("projects").update({ title, status: "generating", aspect_ratio: aspectRatio }).eq("id", pid);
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
    return new Response(JSON.stringify({ error: err.message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
