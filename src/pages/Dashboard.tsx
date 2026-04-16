import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Plus, Film, Sparkles, Clock, Play } from "lucide-react";

type Project = {
  id: string;
  title: string;
  status: string;
  aspect_ratio: string;
  thumbnail_url: string | null;
  created_at: string;
};

const Dashboard = () => {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [profile, setProfile] = useState<{ display_name: string | null; credits: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from("projects").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(6),
      supabase.from("profiles").select("display_name, credits").eq("user_id", user.id).maybeSingle(),
    ]).then(([{ data: pj }, { data: pf }]) => {
      setProjects((pj ?? []) as Project[]);
      setProfile(pf as any);
      setLoading(false);
    });
  }, [user]);

  return (
    <div className="container max-w-6xl py-10 animate-fade-in">
      <div className="flex items-end justify-between mb-10 gap-4 flex-wrap">
        <div>
          <p className="text-sm text-muted-foreground mb-1">Welcome back{profile?.display_name ? `, ${profile.display_name}` : ""}</p>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">Your studio</h1>
        </div>
        <Link to="/create">
          <Button size="lg" className="gradient-bg border-0 hover:opacity-90 shadow-elegant">
            <Plus className="h-4 w-4" /> New video
          </Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-10">
        <StatCard icon={Sparkles} label="Credits" value={profile?.credits?.toString() ?? "—"} accent />
        <StatCard icon={Film} label="Projects" value={projects.length.toString()} />
        <StatCard icon={Clock} label="Plan" value="Free" />
      </div>

      {/* Recent projects */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Recent projects</h2>
        <Link to="/videos" className="text-sm text-muted-foreground hover:text-foreground">View all →</Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => <div key={i} className="aspect-video rounded-xl bg-muted animate-pulse" />)}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((p) => <ProjectCard key={p.id} project={p} />)}
        </div>
      )}
    </div>
  );
};

const StatCard = ({ icon: Icon, label, value, accent }: any) => (
  <div className={`p-5 rounded-xl border ${accent ? "gradient-border" : "bg-gradient-card border-border"}`}>
    <div className="flex items-center justify-between mb-2">
      <span className="text-xs text-muted-foreground uppercase tracking-wider">{label}</span>
      <Icon className={`h-4 w-4 ${accent ? "text-accent" : "text-muted-foreground"}`} />
    </div>
    <div className="font-mono text-2xl font-semibold">{value}</div>
  </div>
);

const EmptyState = () => (
  <div className="rounded-xl border border-dashed border-border p-16 text-center">
    <Film className="h-10 w-10 mx-auto text-muted-foreground mb-4" />
    <h3 className="font-semibold text-lg mb-2">No videos yet</h3>
    <p className="text-muted-foreground text-sm mb-6">Create your first AI video to see it here.</p>
    <Link to="/create">
      <Button className="gradient-bg border-0 hover:opacity-90"><Plus className="h-4 w-4" /> Create your first video</Button>
    </Link>
  </div>
);

export const ProjectCard = ({ project }: { project: Project }) => (
  <Link to={`/editor/${project.id}`} className="group block">
    <div className="aspect-video rounded-xl overflow-hidden bg-gradient-card border border-border group-hover:border-primary/50 transition-all relative">
      {project.thumbnail_url ? (
        <img src={project.thumbnail_url} alt={project.title} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center gradient-radial">
          <Film className="h-10 w-10 text-muted-foreground/40" />
        </div>
      )}
      <div className="absolute inset-0 bg-background/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
        <div className="h-12 w-12 rounded-full gradient-bg flex items-center justify-center"><Play className="h-5 w-5 text-primary-foreground ml-0.5" /></div>
      </div>
      <span className="absolute top-2 right-2 text-[10px] font-mono uppercase px-2 py-0.5 rounded-full glass">{project.status}</span>
    </div>
    <div className="mt-3">
      <h3 className="font-medium text-sm truncate">{project.title}</h3>
      <p className="text-xs text-muted-foreground font-mono mt-0.5">{project.aspect_ratio} · {new Date(project.created_at).toLocaleDateString()}</p>
    </div>
  </Link>
);

export default Dashboard;
