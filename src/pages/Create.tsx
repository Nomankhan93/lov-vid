import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Sparkles, Wand2, Loader2, Check, ArrowRight, Square, RectangleHorizontal, RectangleVertical, Zap, Gauge, Gem } from "lucide-react";
import { templates } from "./Templates";

const aspectOptions = [
  { id: "16:9" as const, label: "Widescreen", sub: "YouTube", icon: RectangleHorizontal },
  { id: "9:16" as const, label: "Vertical", sub: "TikTok / Reels", icon: RectangleVertical },
  { id: "1:1" as const, label: "Square", sub: "Instagram", icon: Square },
];

const qualityOptions = [
  { id: "fast" as const, label: "Fast", sub: "Fal.ai · seconds", icon: Zap, cost: "~5" },
  { id: "balanced" as const, label: "Balanced", sub: "Stability + Claude", icon: Gauge, cost: "~10" },
  { id: "premium" as const, label: "Premium", sub: "Claude + Stability + Runway video", icon: Gem, cost: "~30" },
];

const tones = ["Engaging", "Educational", "Dramatic", "Funny", "Inspirational", "Professional"];

const Create = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<"prompt" | "script">("prompt");
  const [prompt, setPrompt] = useState("");
  const [script, setScript] = useState("");
  const [aspect, setAspect] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [tone, setTone] = useState("Engaging");
  const [quality, setQuality] = useState<"fast" | "balanced" | "premium">("balanced");
  const [step, setStep] = useState<"input" | "generating">("input");
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");

  useEffect(() => {
    const tplId = params.get("template");
    if (tplId) {
      const t = templates.find((x) => x.id === tplId);
      if (t) {
        setAspect(t.aspect as any);
        setPrompt(t.prompt + " ");
      }
    }
  }, [params]);

  const canGo = mode === "prompt" ? prompt.trim().length > 5 : script.trim().length > 20;

  const generate = async () => {
    setStep("generating");
    setProgress(10);
    setProgressLabel("Crafting your script...");

    try {
      const { data, error } = await supabase.functions.invoke("generate-scenes", {
        body: { prompt: mode === "prompt" ? prompt : null, script: mode === "script" ? script : null, aspectRatio: aspect, tone: tone.toLowerCase(), qualityTier: quality },
      });
      if (error) throw error;

      setProgress(40);
      setProgressLabel(`Generating ${data.scenes.length} scenes...`);

      // Generate images + voiceovers in parallel for each scene
      const total = data.scenes.length;
      let done = 0;
      await Promise.all(
        data.scenes.map(async (s: any) => {
          try {
            await Promise.all([
              supabase.functions.invoke("generate-scene-image", { body: { sceneId: s.id } }),
              supabase.functions.invoke("generate-scene-voice", { body: { sceneId: s.id } }),
            ]);
          } catch (e) {
            console.error("scene asset gen failed", e);
          }
          done++;
          setProgress(40 + Math.round((done / total) * 50));
          setProgressLabel(`Rendering scene ${done}/${total}...`);
        })
      );

      // Premium tier: also generate video clips for each scene (Runway is slow, so kick off in background)
      if (quality === "premium") {
        setProgressLabel("Animating scenes with Runway...");
        await Promise.all(
          data.scenes.map((s: any) =>
            supabase.functions.invoke("generate-scene-video", { body: { sceneId: s.id, model: "runway" } }).catch((e) => console.error("video gen failed", e))
          )
        );
      }

      setProgress(95);
      setProgressLabel("Finalizing...");
      await supabase.from("projects").update({ status: "ready" }).eq("id", data.projectId);

      setProgress(100);
      toast.success("Video ready!");
      navigate(`/editor/${data.projectId}`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Generation failed");
      setStep("input");
    }
  };

  if (step === "generating") {
    return (
      <div className="min-h-[80vh] flex items-center justify-center container max-w-xl py-10">
        <div className="w-full text-center animate-fade-in">
          <div className="relative inline-block mb-8">
            <div className="h-24 w-24 rounded-full gradient-bg flex items-center justify-center animate-pulse-glow">
              <Wand2 className="h-10 w-10 text-primary-foreground" />
            </div>
          </div>
          <h2 className="text-2xl font-bold mb-2">Building your video</h2>
          <p className="text-muted-foreground mb-8">{progressLabel}</p>
          <div className="w-full h-2 rounded-full bg-muted overflow-hidden mb-3">
            <div className="h-full gradient-bg transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs font-mono text-muted-foreground">{progress}%</p>

          <div className="mt-12 grid grid-cols-2 gap-3 text-left">
            {[
              { label: "Script generation", done: progress > 30 },
              { label: "Scene breakdown", done: progress > 40 },
              { label: "AI visuals + voiceover", done: progress > 90 },
              { label: "Assembly", done: progress >= 100 },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-2 text-sm p-3 rounded-lg bg-card border border-border">
                {s.done ? <Check className="h-4 w-4 text-accent" /> : <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                <span className={s.done ? "" : "text-muted-foreground"}>{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container max-w-3xl py-10 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">Create a new video</h1>
        <p className="text-muted-foreground text-sm mt-1">Describe your idea or paste a script — AI will do the rest.</p>
      </div>

      <div className="space-y-6">
        <Tabs value={mode} onValueChange={(v) => setMode(v as any)}>
          <TabsList className="grid grid-cols-2 w-full max-w-sm">
            <TabsTrigger value="prompt"><Sparkles className="h-3 w-3 mr-1" /> From prompt</TabsTrigger>
            <TabsTrigger value="script">From script</TabsTrigger>
          </TabsList>
          <TabsContent value="prompt" className="mt-4">
            <div className="space-y-2">
              <Label>What's your video about?</Label>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. The 5 surprising benefits of cold showers"
                className="min-h-[120px] resize-none text-base"
              />
            </div>
          </TabsContent>
          <TabsContent value="script" className="mt-4">
            <div className="space-y-2">
              <Label>Paste your script</Label>
              <Textarea
                value={script}
                onChange={(e) => setScript(e.target.value)}
                placeholder="Paste the full script you want to turn into a video..."
                className="min-h-[200px] resize-none text-base font-mono"
              />
            </div>
          </TabsContent>
        </Tabs>

        <div className="space-y-2">
          <Label>Aspect ratio</Label>
          <div className="grid grid-cols-3 gap-3">
            {aspectOptions.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setAspect(opt.id)}
                className={`p-4 rounded-xl border text-left transition-all ${
                  aspect === opt.id ? "border-primary bg-primary/5 shadow-elegant" : "border-border bg-card hover:border-primary/40"
                }`}
              >
                <opt.icon className="h-5 w-5 mb-2 text-primary" />
                <div className="font-medium text-sm">{opt.label}</div>
                <div className="text-xs text-muted-foreground">{opt.sub}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Quality tier</Label>
          <div className="grid grid-cols-3 gap-3">
            {qualityOptions.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setQuality(opt.id)}
                className={`p-4 rounded-xl border text-left transition-all ${
                  quality === opt.id ? "border-primary bg-primary/5 shadow-elegant" : "border-border bg-card hover:border-primary/40"
                }`}
              >
                <opt.icon className="h-5 w-5 mb-2 text-primary" />
                <div className="font-medium text-sm">{opt.label}</div>
                <div className="text-xs text-muted-foreground">{opt.sub}</div>
                <div className="text-[10px] font-mono text-accent mt-1">{opt.cost} credits</div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Tone</Label>
          <div className="flex flex-wrap gap-2">
            {tones.map((t) => (
              <button
                key={t}
                onClick={() => setTone(t)}
                className={`px-3 py-1.5 text-sm rounded-full border transition ${
                  tone === t ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between p-4 rounded-xl glass">
          <div className="flex items-center gap-2 text-sm">
            <Sparkles className="h-4 w-4 text-accent" />
            <span className="text-muted-foreground">Estimated cost:</span>
            <span className="font-mono font-semibold">{qualityOptions.find((q) => q.id === quality)?.cost} credits</span>
          </div>
          <Button onClick={generate} disabled={!canGo} size="lg" className="gradient-bg border-0 hover:opacity-90 shadow-elegant">
            Generate video <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Create;
