import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Globe, Landmark, FileText, FolderOpen, Facebook, Instagram, Linkedin, Twitter, Youtube, Music2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import AdminBillingSettings from "./AdminBillingSettings";
import AdminResumeBuilder from "./AdminResumeBuilder";
import AdminDocuments from "./AdminDocuments";

// Only settings that something on the site actually reads live here.
const SECTIONS = [
  { key: "general", label: "General & social", icon: Globe },
  { key: "billing", label: "Billing details", icon: Landmark },
  { key: "cv", label: "CV builder", icon: FileText },
  { key: "documents", label: "Documents", icon: FolderOpen },
] as const;
type SectionKey = (typeof SECTIONS)[number]["key"];

const SOCIAL = [
  { key: "social_facebook", label: "Facebook", Icon: Facebook, placeholder: "https://www.facebook.com/…" },
  { key: "social_instagram", label: "Instagram", Icon: Instagram, placeholder: "https://www.instagram.com/…" },
  { key: "social_linkedin", label: "LinkedIn", Icon: Linkedin, placeholder: "https://www.linkedin.com/company/…" },
  { key: "social_twitter", label: "X", Icon: Twitter, placeholder: "https://x.com/…" },
  { key: "social_youtube", label: "YouTube", Icon: Youtube, placeholder: "https://www.youtube.com/@…" },
  { key: "social_tiktok", label: "TikTok", Icon: Music2, placeholder: "https://www.tiktok.com/@…" },
] as const;

function SocialLinks() {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.from("admin_settings").select("key,value").like("key", "social_%").then(({ data }) => {
      const map: Record<string, string> = {};
      (data ?? []).forEach((r: { key: string; value: unknown }) => { map[r.key] = typeof r.value === "string" ? r.value : ""; });
      setValues(map);
      setLoading(false);
    });
  }, []);

  const save = async () => {
    const bad = SOCIAL.find(({ key }) => (values[key] || "").trim() && !/^https:\/\/\S+$/i.test((values[key] || "").trim()));
    if (bad) { toast.error(`${bad.label}: use a full address starting with https://`); return; }
    setSaving(true);
    const rows = SOCIAL.map(({ key }) => ({ key, value: (values[key] || "").trim() }));
    const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
    setSaving(false);
    if (error) { toast.error("Could not save the social links"); return; }
    queryClient.invalidateQueries({ queryKey: ["social-links"] });
    toast.success("Social links saved");
  };

  return (
    <section className="rounded-[18px] border border-border bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Social links</h2>
          <p className="mt-1 max-w-[560px] text-sm text-muted-foreground">
            Used everywhere: the site footer, the Facebook follow cards and the footer of every email. Leave one empty to hide it. Emails pick up a change within 5 minutes.
          </p>
        </div>
        <button type="button" onClick={save} disabled={saving || loading} className="h-10 rounded-[10px] bg-ink px-5 text-sm font-semibold text-white disabled:opacity-50">
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {SOCIAL.map(({ key, label, Icon, placeholder }) => (
          <label key={key} className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
            {label}
            <span className="flex h-11 items-center gap-2.5 rounded-[10px] border border-border bg-white px-3 focus-within:border-ink">
              <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                type="url"
                inputMode="url"
                value={values[key] ?? ""}
                disabled={loading}
                onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                placeholder={placeholder}
                className="h-full min-w-0 flex-1 bg-transparent text-sm font-normal outline-none placeholder:text-muted-foreground/70"
              />
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}

export default function AdminSettings() {
  const [params, setParams] = useSearchParams();
  const section = (SECTIONS.find((s) => s.key === params.get("section"))?.key ?? "general") as SectionKey;

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 pb-12 pt-7 sm:px-8">
      <div>
        <h1 className="font-display text-[38px] font-bold leading-tight tracking-[-0.8px] text-ink">Settings</h1>
        <p className="mt-1.5 text-[15px] text-muted-foreground">Settings that change how jobs.al works.</p>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto rounded-[18px] border border-border bg-white p-2 lg:sticky lg:top-20 lg:flex-col">
          {SECTIONS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setParams(key === "general" ? {} : { section: key })}
              aria-current={section === key ? "page" : undefined}
              className={cn(
                "flex min-h-10 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-[10px] px-3 text-left text-sm transition-colors",
                section === key ? "bg-[#F1EFEB] font-semibold text-ink" : "font-medium text-[#33373F] hover:bg-[#F7F6F3]",
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {section === "general" && <SocialLinks />}
          {section === "billing" && <AdminBillingSettings />}
          {section === "cv" && <AdminResumeBuilder />}
          {section === "documents" && <AdminDocuments />}
        </div>
      </div>
    </div>
  );
}
