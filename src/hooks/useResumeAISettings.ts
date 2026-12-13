import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { RESUME_TEMPLATES } from "@/components/resume-templates/registry";

export const RESUME_AI_KEYS = [
  "resume_ai_enabled",
  "resume_ai_summary_enabled",
  "resume_ai_skills_enabled",
  "resume_ai_experience_enabled",
  "resume_ai_cover_letter_enabled",
  "resume_ai_model",
  "resume_ai_daily_limit",
] as const;

export type ResumeAISettings = Record<string, string>;

export const RESUME_AI_DEFAULTS: ResumeAISettings = {
  resume_ai_enabled: "true",
  resume_ai_summary_enabled: "true",
  resume_ai_skills_enabled: "true",
  resume_ai_experience_enabled: "true",
  resume_ai_cover_letter_enabled: "true",
  resume_ai_model: "deepseek-chat",
  resume_ai_daily_limit: "20",
  resume_ai_templates_off: "",
};

export function isOn(settings: ResumeAISettings | undefined, key: string) {
  const value = settings?.[key] ?? RESUME_AI_DEFAULTS[key];
  return value === "true";
}

export function useResumeAISettings() {
  return useQuery({
    queryKey: ["resume-ai-settings"],
    queryFn: async (): Promise<ResumeAISettings> => {
      const { data, error } = await supabase
        .from("admin_settings")
        .select("key, value")
        .like("key", "resume_ai_%");

      if (error) throw error;

      const merged: ResumeAISettings = { ...RESUME_AI_DEFAULTS };
      (data || []).forEach((row) => {
        if (row.value !== null && row.value !== undefined) merged[row.key] = row.value;
      });
      return merged;
    },
    staleTime: 5 * 60 * 1000,
  });
}

/** Admin can switch CV templates off for new CVs. Stored as a comma list of slugs in resume_ai_templates_off. */
export const TEMPLATES_OFF_KEY = "resume_ai_templates_off";

export function useEnabledTemplates() {
  const { data } = useResumeAISettings();
  const off = new Set(String(data?.[TEMPLATES_OFF_KEY] ?? "").split(",").map((s) => s.trim()).filter(Boolean));
  const enabled = RESUME_TEMPLATES.filter((t) => !off.has(t.slug));
  // Never leave the builder with nothing to pick.
  return { templates: enabled.length ? enabled : RESUME_TEMPLATES, off, isOff: (slug: string) => off.has(slug) };
}
