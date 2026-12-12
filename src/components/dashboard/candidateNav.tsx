import { useAuth } from "@/contexts/AuthContext";
import { LayoutDashboard, Bookmark, FileText, Sparkles, Eye } from "lucide-react";
import type { DashboardNavSection } from "./DashboardShell";

export const candidateNavSections: DashboardNavSection[] = [
  {
    items: [
      { to: "/my-applications", label: "My applications", icon: <LayoutDashboard />, exact: true },
      { to: "/saved-jobs", label: "Saved jobs", icon: <Bookmark /> },
      { to: "/recommended-jobs", label: "Recommended", icon: <Sparkles /> },
      { to: "/my-resumes", label: "My resumes", icon: <FileText /> },
      { to: "/my-documents", label: "My documents", icon: <FileText /> },
      { to: "/candidate/visibility", label: "Visibility", icon: <Eye /> },
    ],
  },
];

/** Candidate identity card shown under the logo in the sidebar. */
export function CandidateBrandCard() {
  const { user } = useAuth();
  const email = user?.email || "";
  const initials = (email[0] || "U").toUpperCase();
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border p-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-tint text-[13px] font-bold text-brand-red">
        {initials}
      </span>
      <span className="flex min-w-0 flex-col">
        <strong className="truncate text-sm">{email.split("@")[0] || "Candidate"}</strong>
        <span className="truncate text-xs text-muted-foreground">{email}</span>
      </span>
    </div>
  );
}
