import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Sparkles, ShoppingBag, GraduationCap, Newspaper, TrendingUp, Heart } from "lucide-react";

const templates = [
  { id: "youtube-short", title: "YouTube Short", desc: "Hook-first vertical video for Shorts", icon: Sparkles, aspect: "9:16", prompt: "A 30-second hook-first YouTube Short about" },
  { id: "product-promo", title: "Product promo", desc: "Showcase product features fast", icon: ShoppingBag, aspect: "1:1", prompt: "A snappy product promo highlighting key features of" },
  { id: "explainer", title: "Explainer", desc: "Break down a complex topic simply", icon: GraduationCap, aspect: "16:9", prompt: "An educational explainer that simply breaks down" },
  { id: "news-recap", title: "News recap", desc: "Quick news/updates style video", icon: Newspaper, aspect: "16:9", prompt: "A quick news-style recap covering" },
  { id: "social-ad", title: "Social ad", desc: "High-converting ad for IG/TikTok", icon: TrendingUp, aspect: "9:16", prompt: "A high-converting social media ad for" },
  { id: "story", title: "Story / testimonial", desc: "Heartfelt narrative video", icon: Heart, aspect: "9:16", prompt: "A heartfelt testimonial-style story about" },
];

const Templates = () => {
  const navigate = useNavigate();
  return (
    <div className="container max-w-6xl py-10 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">Templates</h1>
        <p className="text-muted-foreground text-sm mt-1">Start from a proven format. Customize the prompt to your topic.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {templates.map((t) => (
          <button
            key={t.id}
            onClick={() => navigate(`/create?template=${t.id}`)}
            className="text-left p-6 rounded-xl bg-gradient-card border border-border hover:border-primary/50 transition-all hover:shadow-elegant group"
          >
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition">
              <t.icon className="h-5 w-5 text-primary" />
            </div>
            <h3 className="font-semibold mb-1">{t.title}</h3>
            <p className="text-sm text-muted-foreground mb-3">{t.desc}</p>
            <span className="text-xs font-mono text-muted-foreground px-2 py-0.5 rounded-full bg-muted">{t.aspect}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export { templates };
export default Templates;
