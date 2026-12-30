import { supabase } from "@/integrations/supabase/client";

export type SocialClick = {
  kind: "follow" | "share";
  source: "website" | "email";
  /** Where the link sits, e.g. footer_card, job_sidebar, fb_box. */
  placement: string;
  /** Email template slug, for clicks that came from an email. */
  email?: string;
};

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|inspectiontool|facebookexternalhit/i;
const clip = (v: string | undefined, n = 80) => (v ? v.replace(/[^\w.\-/]/g, "").slice(0, n) : undefined);

/** Logs one Facebook click in the analytics table (admin sees it under Analytics). Never throws. */
export async function trackSocialClick(c: SocialClick): Promise<void> {
  try {
    if (typeof navigator === "undefined" || BOT.test(navigator.userAgent || "") || (navigator as any).webdriver) return;
    const { data } = await supabase.auth.getSession();
    await supabase.from("analytics").insert({
      event_type: "social_click",
      user_id: data.session?.user.id ?? null,
      user_agent: (navigator.userAgent || "").slice(0, 300),
      event_data: {
        network: "facebook",
        kind: c.kind,
        source: c.source,
        placement: clip(c.placement) ?? "other",
        email: clip(c.email),
        page: clip(window.location.pathname, 200),
      },
    } as any);
  } catch {
    /* tracking must never break a click */
  }
}
