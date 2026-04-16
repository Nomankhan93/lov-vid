import { Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

export const Logo = ({ to = "/", showText = true }: { to?: string; showText?: boolean }) => (
  <Link to={to} className="flex items-center gap-2 group">
    <div className="relative h-8 w-8 rounded-lg gradient-bg flex items-center justify-center shadow-elegant group-hover:scale-105 transition-transform">
      <Sparkles className="h-4 w-4 text-primary-foreground" />
    </div>
    {showText && <span className="font-bold text-lg tracking-tight">Kinetic</span>}
  </Link>
);
