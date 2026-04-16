import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, Play, Pause, RefreshCw, Download, Loader2, Mic, Music as MusicIcon, Type, Film, Wand2 } from "lucide-react";

type Scene = {
  id: string;
  project_id: string;
  order_index: number;
  caption_text: string;
  image_prompt: string | null;
  image_url: string | null;
  voice_url: string | null;
  video_url: string | null;
  render_model: string | null;
  duration_seconds: number;
};

type Project = {
  id: string;
  title: string;
  aspect_ratio: "16:9" | "9:16" | "1:1";
  voice_id: string;
  music_id: string;
  status: "draft" | "generating" | "ready" | "failed";
  quality_tier: "fast" | "balanced" | "premium";
};

const VOICES = [
  { id: "rachel", name: "Rachel", lang: "EN-US", desc: "Warm female" },
  { id: "adam", name: "Adam", lang: "EN-US", desc: "Deep male" },
  { id: "bella", name: "Bella", lang: "EN-UK", desc: "Crisp female" },
  { id: "antoni", name: "Antoni", lang: "EN-US", desc: "Friendly male" },
];

const MUSIC = [
  { id: "uplifting", name: "Uplifting", genre: "Pop" },
  { id: "cinematic", name: "Cinematic", genre: "Orchestral" },
  { id: "chill", name: "Chill", genre: "Lo-fi" },
  { id: "energetic", name: "Energetic", genre: "Electronic" },
];

const Editor = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [regenerating, setRegenerating] = useState<string | null>(null);
  const [regeneratingVoice, setRegeneratingVoice] = useState<string | null>(null);
  const [animatingScene, setAnimatingScene] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const playTimer = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase.from("projects").select("*").eq("id", id).maybeSingle(),
      supabase.from("scenes").select("*").eq("project_id", id).order("order_index"),
    ]).then(([{ data: p }, { data: s }]) => {
      setProject(p as Project);
      setScenes((s ?? []) as Scene[]);
      setLoading(false);
    });
  }, [id]);

  // Realtime updates for scene image
  useEffect(() => {
    if (!id) return;
    const ch = supabase
      .channel(`scenes-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "scenes", filter: `project_id=eq.${id}` },
        (payload: any) => {
          setScenes((prev) => prev.map((s) => s.id === payload.new.id ? { ...s, ...payload.new } : s));
        })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  // Playback: walks through scenes with real audio + video
  useEffect(() => {
    if (!playing) {
      if (playTimer.current) window.clearTimeout(playTimer.current);
      if (audioRef.current) audioRef.current.pause();
      if (videoRef.current) videoRef.current.pause();
      return;
    }
    const scene = scenes[activeIdx];
    if (!scene) { setPlaying(false); return; }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (scene.voice_url) {
      const audio = new Audio(scene.voice_url);
      audioRef.current = audio;
      audio.play().catch((e) => console.error("audio play failed", e));
    }
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }

    playTimer.current = window.setTimeout(() => {
      if (activeIdx < scenes.length - 1) setActiveIdx(activeIdx + 1);
      else { setPlaying(false); setActiveIdx(0); }
    }, scene.duration_seconds * 1000);

    return () => {
      if (playTimer.current) window.clearTimeout(playTimer.current);
    };
  }, [playing, activeIdx, scenes]);

  const updateScene = async (sceneId: string, patch: Partial<Scene>) => {
    setScenes((prev) => prev.map((s) => s.id === sceneId ? { ...s, ...patch } : s));
    await supabase.from("scenes").update(patch).eq("id", sceneId);
  };

  const updateProject = async (patch: Partial<Project>) => {
    if (!project) return;
    setProject({ ...project, ...patch });
    await supabase.from("projects").update(patch as any).eq("id", project.id);
  };

  const regenerateImage = async (scene: Scene) => {
    setRegenerating(scene.id);
    try {
      const { error } = await supabase.functions.invoke("generate-scene-image", { body: { sceneId: scene.id } });
      if (error) throw error;
      toast.success("Scene regenerated");
    } catch (err: any) {
      toast.error(err.message || "Regen failed");
    } finally {
      setRegenerating(null);
    }
  };

  const regenerateVoice = async (scene: Scene) => {
    setRegeneratingVoice(scene.id);
    try {
      const { data, error } = await supabase.functions.invoke("generate-scene-voice", { body: { sceneId: scene.id } });
      if (error) throw error;
      if (data?.voice_url) {
        setScenes((prev) => prev.map((s) => s.id === scene.id ? { ...s, voice_url: data.voice_url } : s));
      }
      toast.success("Voiceover regenerated");
    } catch (err: any) {
      toast.error(err.message || "Voice regen failed");
    } finally {
      setRegeneratingVoice(null);
    }
  };

  const animateScene = async (scene: Scene) => {
    setAnimatingScene(scene.id);
    try {
      const { data, error } = await supabase.functions.invoke("generate-scene-video", {
        body: { sceneId: scene.id, model: project?.quality_tier === "premium" ? "runway" : "fal" },
      });
      if (error) throw error;
      if (data?.video_url) {
        setScenes((prev) => prev.map((s) => s.id === scene.id ? { ...s, video_url: data.video_url, render_model: data.model } : s));
      }
      toast.success("Scene animated!");
    } catch (err: any) {
      toast.error(err.message || "Animation failed");
    } finally {
      setAnimatingScene(null);
    }
  };

  const exportVideo = async () => {
    setExporting(true);
    setExportProgress(0);
    for (let i = 0; i <= 100; i += 5) {
      await new Promise((r) => setTimeout(r, 80));
      setExportProgress(i);
    }
    setExporting(false);
    toast.success("Export ready! (mock)", {
      description: "In production, this assembles a real MP4 server-side.",
    });
    setExportOpen(false);
  };

  if (loading) {
    return <div className="container py-20 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  if (!project) {
    return <div className="container py-20 text-center text-muted-foreground">Project not found</div>;
  }

  const active = scenes[activeIdx];
  const aspectClass =
    project.aspect_ratio === "9:16" ? "aspect-[9/16] max-h-[60vh]" :
    project.aspect_ratio === "1:1" ? "aspect-square" : "aspect-video";

  return (
    <div className="container max-w-7xl py-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Button variant="ghost" size="icon" onClick={() => navigate("/videos")}><ArrowLeft className="h-4 w-4" /></Button>
          <Input
            value={project.title}
            onChange={(e) => setProject({ ...project, title: e.target.value })}
            onBlur={() => updateProject({ title: project.title })}
            className="text-lg font-semibold border-0 bg-transparent focus-visible:ring-0 max-w-md px-2"
          />
        </div>
        <Button onClick={() => setExportOpen(true)} className="gradient-bg border-0 hover:opacity-90">
          <Download className="h-4 w-4" /> Export
        </Button>
      </div>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6">
        {/* Preview & Timeline */}
        <div className="space-y-4">
          {/* Player */}
          <div className="gradient-border rounded-2xl p-px shadow-elegant">
            <div className="rounded-2xl bg-card overflow-hidden">
              <div className={`${aspectClass} mx-auto bg-black relative overflow-hidden`}>
                {active?.video_url ? (
                  <video
                    ref={videoRef}
                    key={active.id}
                    src={active.video_url}
                    className="w-full h-full object-cover animate-fade-in"
                    autoPlay={playing}
                    muted
                    loop
                    playsInline
                  />
                ) : active?.image_url ? (
                  <img src={active.image_url} alt={active.caption_text} className="w-full h-full object-cover animate-fade-in" key={active.id} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-muted">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                )}
                {active && (
                  <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-black/90 to-transparent">
                    <p className="text-white text-center font-semibold text-lg md:text-xl drop-shadow-lg">{active.caption_text}</p>
                  </div>
                )}
              </div>

              {/* Controls */}
              <div className="p-4 border-t border-border flex items-center gap-3">
                <Button size="icon" variant="ghost" onClick={() => setPlaying(!playing)}>
                  {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                </Button>
                <div className="flex-1 h-1 rounded-full bg-muted overflow-hidden">
                  <div className="h-full gradient-bg transition-all" style={{ width: `${((activeIdx + 1) / scenes.length) * 100}%` }} />
                </div>
                <span className="text-xs font-mono text-muted-foreground">
                  Scene {activeIdx + 1}/{scenes.length}
                </span>
              </div>
            </div>
          </div>

          {/* Timeline */}
          <div className="rounded-xl bg-card border border-border p-4">
            <div className="flex items-center gap-2 mb-3">
              <Film className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">Timeline</span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {scenes.map((s, i) => (
                <button
                  key={s.id}
                  onClick={() => setActiveIdx(i)}
                  className={`shrink-0 w-32 rounded-lg overflow-hidden border-2 transition ${i === activeIdx ? "border-primary shadow-elegant" : "border-transparent hover:border-border"}`}
                >
                  <div className="aspect-video bg-muted relative">
                    {s.image_url ? (
                      <img src={s.image_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
                    )}
                    <span className="absolute top-1 left-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/60 text-white">{i + 1}</span>
                    {s.video_url && (
                      <span className="absolute top-1 right-1 text-[9px] font-mono px-1 py-0.5 rounded bg-primary/80 text-primary-foreground">▶</span>
                    )}
                  </div>
                  <div className="p-1.5 text-[10px] truncate text-left">{s.caption_text}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right panel */}
        <div className="space-y-4">
          {/* Scene editor */}
          {active && (
            <div className="rounded-xl bg-card border border-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">Scene {activeIdx + 1}</h3>
                <Button size="sm" variant="ghost" onClick={() => regenerateImage(active)} disabled={regenerating === active.id}>
                  {regenerating === active.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                  <span className="ml-1 text-xs">Regen</span>
                </Button>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground">Caption</label>
                <Textarea
                  value={active.caption_text}
                  onChange={(e) => setScenes((p) => p.map((s) => s.id === active.id ? { ...s, caption_text: e.target.value } : s))}
                  onBlur={() => updateScene(active.id, { caption_text: active.caption_text })}
                  className="min-h-[70px] resize-none text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground">Visual prompt</label>
                <Textarea
                  value={active.image_prompt ?? ""}
                  onChange={(e) => setScenes((p) => p.map((s) => s.id === active.id ? { ...s, image_prompt: e.target.value } : s))}
                  onBlur={() => updateScene(active.id, { image_prompt: active.image_prompt })}
                  className="min-h-[60px] resize-none text-xs font-mono"
                />
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-border">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Mic className="h-3 w-3" />
                  {active.voice_url ? "Voiceover ready" : "No voiceover"}
                </div>
                <Button size="sm" variant="ghost" onClick={() => regenerateVoice(active)} disabled={regeneratingVoice === active.id}>
                  {regeneratingVoice === active.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                  <span className="ml-1 text-xs">Regen voice</span>
                </Button>
              </div>
              {active.voice_url && (
                <audio key={active.voice_url} src={active.voice_url} controls className="w-full h-8" />
              )}
              <div className="flex items-center justify-between pt-2 border-t border-border">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Film className="h-3 w-3" />
                  {active.video_url ? (
                    <span className="text-accent">Animated</span>
                  ) : "Static image"}
                </div>
                <Button size="sm" variant="ghost" onClick={() => animateScene(active)} disabled={animatingScene === active.id || !active.image_url}>
                  {animatingScene === active.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                  <span className="ml-1 text-xs">{active.video_url ? "Re-animate" : "Animate scene"}</span>
                </Button>
              </div>
              {active.render_model && (
                <div className="text-[10px] font-mono text-muted-foreground">Model: {active.render_model}</div>
              )}
            </div>
          )}

          {/* Voice */}
          <div className="rounded-xl bg-card border border-border p-4">
            <div className="flex items-center gap-2 mb-3"><Mic className="h-4 w-4 text-primary" /><h3 className="font-semibold text-sm">Voice</h3></div>
            <div className="grid grid-cols-2 gap-2">
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  onClick={() => updateProject({ voice_id: v.id })}
                  className={`p-2.5 rounded-lg border text-left transition ${project.voice_id === v.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
                >
                  <div className="text-sm font-medium">{v.name}</div>
                  <div className="text-[10px] text-muted-foreground font-mono">{v.lang} · {v.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Music */}
          <div className="rounded-xl bg-card border border-border p-4">
            <div className="flex items-center gap-2 mb-3"><MusicIcon className="h-4 w-4 text-primary" /><h3 className="font-semibold text-sm">Background music</h3></div>
            <div className="space-y-1.5">
              {MUSIC.map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateProject({ music_id: m.id })}
                  className={`w-full p-2.5 rounded-lg border text-left transition flex items-center justify-between ${project.music_id === m.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
                >
                  <div>
                    <div className="text-sm font-medium">{m.name}</div>
                    <div className="text-[10px] text-muted-foreground font-mono">{m.genre}</div>
                  </div>
                  <div className="flex gap-0.5 items-end h-4">
                    {[3, 5, 2, 6, 4].map((h, i) => <div key={i} className="w-0.5 bg-primary/40 rounded-full" style={{ height: `${h * 3}px` }} />)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Captions style placeholder */}
          <div className="rounded-xl bg-card border border-border p-4">
            <div className="flex items-center gap-2 mb-2"><Type className="h-4 w-4 text-primary" /><h3 className="font-semibold text-sm">Captions</h3></div>
            <p className="text-xs text-muted-foreground">Auto-generated from scene text. Styling coming soon.</p>
          </div>
        </div>
      </div>

      {/* Export Dialog */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Export video</DialogTitle>
            <DialogDescription>Choose a format and quality. We'll render and download your MP4.</DialogDescription>
          </DialogHeader>
          {exporting ? (
            <div className="py-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
              <p className="text-sm text-muted-foreground mb-3">Rendering... {exportProgress}%</p>
              <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                <div className="h-full gradient-bg transition-all" style={{ width: `${exportProgress}%` }} />
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 py-2">
                {["YouTube", "TikTok", "Reels"].map((fmt) => (
                  <button key={fmt} className="p-3 rounded-lg border border-border hover:border-primary/50 text-sm">{fmt}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {["1080p HD", "4K"].map((q) => (
                  <button key={q} className="p-3 rounded-lg border border-border hover:border-primary/50 text-sm font-mono">{q}</button>
                ))}
              </div>
              <DialogFooter>
                <Button onClick={exportVideo} className="gradient-bg border-0 w-full"><Download className="h-4 w-4 mr-1" /> Render & download</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Editor;
