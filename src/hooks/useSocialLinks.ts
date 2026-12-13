import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Social links saved in Admin > Settings. Every footer, card and button reads them from here. */
export type SocialKey = "social_facebook" | "social_instagram" | "social_linkedin" | "social_twitter" | "social_youtube" | "social_tiktok";

const isUrl = (v: unknown): v is string => typeof v === "string" && /^https?:\/\/\S+$/i.test(v.trim());

export function useSocialLinks() {
  const { data } = useQuery({
    queryKey: ["social-links"],
    queryFn: async () => {
      const { data, error } = await supabase.from("admin_settings").select("key,value").like("key", "social_%");
      if (error) throw error;
      const map: Partial<Record<SocialKey, string>> = {};
      (data ?? []).forEach((r: { key: string; value: unknown }) => {
        if (isUrl(r.value)) map[r.key as SocialKey] = String(r.value).trim();
      });
      return map;
    },
    staleTime: 10 * 60_000,
  });
  return data ?? {};
}
