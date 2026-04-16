import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { ArrowRight, Sparkles, Wand2, Mic, Music, Languages, Zap, Play, Film, Image as ImageIcon } from "lucide-react";

const Landing = () => {
  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* Header */}
      <header className="fixed top-0 inset-x-0 z-50 glass">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
          <nav className="hidden md:flex items-center gap-8 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition">Features</a>
            <a href="#how" className="hover:text-foreground transition">How it works</a>
            <a href="#templates" className="hover:text-foreground transition">Templates</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/auth"><Button variant="ghost" size="sm">Sign in</Button></Link>
            <Link to="/auth?mode=signup">
              <Button size="sm" className="gradient-bg border-0 hover:opacity-90">Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative pt-40 pb-32 gradient-radial">
        <div className="container relative">
          <div className="max-w-4xl mx-auto text-center animate-fade-in">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass text-xs font-medium mb-8">
              <Sparkles className="h-3 w-3 text-accent" />
              <span>Powered by Lovable AI</span>
            </div>
            <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6 leading-[1.05]">
              Turn your words into <span className="gradient-text">cinematic videos</span>
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10">
              Type a prompt, paste a script, and watch AI generate scenes, voiceover, captions, and music — ready to publish on YouTube, TikTok, and Reels.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link to="/auth?mode=signup">
                <Button size="lg" className="gradient-bg border-0 hover:opacity-90 shadow-elegant text-base h-12 px-6">
                  Start creating free
                  <ArrowRight className="ml-1" />
                </Button>
              </Link>
              <Button size="lg" variant="outline" className="h-12 px-6 text-base">
                <Play className="mr-1 h-4 w-4" /> Watch demo
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-6 font-mono">100 free credits · No credit card required</p>
          </div>

          {/* Hero visual */}
          <div className="mt-20 max-w-5xl mx-auto animate-slide-up">
            <div className="gradient-border rounded-2xl p-1 shadow-elegant glow">
              <div className="rounded-2xl bg-card aspect-video relative overflow-hidden">
                <div className="absolute inset-0 gradient-radial opacity-50" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="relative">
                    <div className="h-20 w-20 rounded-full gradient-bg flex items-center justify-center animate-pulse-glow shadow-elegant">
                      <Play className="h-8 w-8 text-primary-foreground ml-1" />
                    </div>
                  </div>
                </div>
                <div className="absolute bottom-6 left-6 right-6 flex items-center gap-3">
                  <div className="flex-1 h-1 bg-muted/50 rounded-full overflow-hidden">
                    <div className="h-full w-1/3 gradient-bg" />
                  </div>
                  <span className="text-xs font-mono text-muted-foreground">00:12 / 00:45</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 border-t border-border/50">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">Everything you need, in one tool</h2>
            <p className="text-muted-foreground text-lg">From script to final cut — Kinetic handles the entire pipeline.</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { icon: Wand2, title: "AI script generation", desc: "Turn a one-liner into a full narrative with hook, body, and CTA." },
              { icon: ImageIcon, title: "Scene visuals", desc: "Each scene gets a custom AI-generated image that fits the story." },
              { icon: Mic, title: "Realistic voiceover", desc: "Choose from natural voices in 30+ languages and accents." },
              { icon: Languages, title: "Auto captions", desc: "Animated, styled captions perfectly synced with the voiceover." },
              { icon: Music, title: "Background music", desc: "Royalty-free tracks that match the tone and pace of your video." },
              { icon: Film, title: "Multi-format export", desc: "One click to publish for YouTube, TikTok, Reels, and Shorts." },
            ].map((f) => (
              <div key={f.title} className="group p-6 rounded-xl bg-gradient-card border border-border hover:border-primary/40 transition-all hover:shadow-elegant">
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition">
                  <f.icon className="h-5 w-5 text-primary" />
                </div>
                <h3 className="font-semibold mb-1.5">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="py-24 border-t border-border/50">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">From idea to video in <span className="gradient-text">3 steps</span></h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              { n: "01", title: "Describe your idea", desc: "Type a prompt or paste your script. Pick aspect ratio and tone." },
              { n: "02", title: "AI builds the video", desc: "Scenes, visuals, voiceover, and captions generated in seconds." },
              { n: "03", title: "Tweak and export", desc: "Regenerate any scene, swap voices, then download in HD." },
            ].map((s) => (
              <div key={s.n} className="relative p-8 rounded-xl glass">
                <div className="font-mono text-xs text-accent mb-4">{s.n}</div>
                <h3 className="text-xl font-semibold mb-2">{s.title}</h3>
                <p className="text-muted-foreground text-sm">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-32 border-t border-border/50">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center p-12 rounded-2xl gradient-border shadow-elegant">
            <Zap className="h-10 w-10 text-accent mx-auto mb-4" />
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">Ready to make your first video?</h2>
            <p className="text-muted-foreground text-lg mb-8">Join creators producing videos 10× faster with AI.</p>
            <Link to="/auth?mode=signup">
              <Button size="lg" className="gradient-bg border-0 hover:opacity-90 shadow-elegant h-12 px-8 text-base">
                Get started free <ArrowRight className="ml-1" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border/50 py-8">
        <div className="container flex items-center justify-between text-sm text-muted-foreground">
          <Logo />
          <p className="font-mono text-xs">© 2026 Kinetic AI</p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
