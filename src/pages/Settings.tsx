import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";

const Settings = () => {
  const { user } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [credits, setCredits] = useState(0);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("display_name, credits").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => { setDisplayName(data?.display_name ?? ""); setCredits(data?.credits ?? 0); });
    supabase.from("credit_transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => setTransactions(data ?? []));
  }, [user]);

  const save = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ display_name: displayName }).eq("user_id", user.id);
    setSaving(false);
    if (error) toast.error(error.message); else toast.success("Profile updated");
  };

  return (
    <div className="container max-w-3xl py-10 animate-fade-in space-y-8">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">{user?.email}</p>
      </div>

      <section className="p-6 rounded-xl bg-gradient-card border border-border">
        <h2 className="font-semibold mb-4">Profile</h2>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Display name</Label>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <Button onClick={save} disabled={saving} className="gradient-bg border-0">{saving ? "Saving..." : "Save"}</Button>
        </div>
      </section>

      <section className="p-6 rounded-xl bg-gradient-card border border-border">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Credits</h2>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <span className="font-mono text-2xl font-semibold">{credits}</span>
          </div>
        </div>
        <div className="text-sm text-muted-foreground mb-4">Each video costs ~10 credits depending on length.</div>
        <h3 className="text-xs uppercase text-muted-foreground tracking-wider mb-2">Recent transactions</h3>
        <div className="space-y-1.5">
          {transactions.length === 0 && <p className="text-sm text-muted-foreground">No transactions yet.</p>}
          {transactions.map((t) => (
            <div key={t.id} className="flex items-center justify-between text-sm py-1.5 border-b border-border/30">
              <span>{t.reason}</span>
              <span className={`font-mono ${t.delta > 0 ? "text-accent" : "text-muted-foreground"}`}>
                {t.delta > 0 ? "+" : ""}{t.delta}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Settings;
