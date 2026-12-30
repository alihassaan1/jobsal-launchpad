import { useEffect } from "react";
import { useSocialLinks } from "@/hooks/useSocialLinks";
import { trackSocialClick } from "@/lib/trackSocial";

const norm = (u: string) => u.replace(/^https?:\/\/(www\.|m\.)?/i, "").replace(/\/+$/, "").toLowerCase();

/**
 * Counts clicks on jobs.al's Facebook links anywhere on the site (follow links and share buttons).
 * A link can say where it sits with data-fb-placement on itself or a parent.
 */
export default function SocialClickTracker() {
  const { social_facebook: fbUrl } = useSocialLinks();

  useEffect(() => {
    const page = fbUrl ? norm(fbUrl) : null;
    const onClick = (e: MouseEvent) => {
      if (e.type === "auxclick" && e.button !== 1) return;
      const el = (e.target as Element | null)?.closest?.("a, button[data-fb-placement]") as HTMLElement | null;
      if (!el) return;
      const href = el instanceof HTMLAnchorElement ? el.href : "";
      const placement = (el.closest("[data-fb-placement]") as HTMLElement | null)?.dataset.fbPlacement;
      const isShare = /facebook\.com\/sharer/i.test(href) || el.dataset.fbKind === "share";
      const isFollow = !isShare && !!href && !!page && norm(href.split("?")[0]) === page;
      if (!isShare && !isFollow) return;
      void trackSocialClick({ kind: isShare ? "share" : "follow", source: "website", placement: placement ?? "other" });
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  }, [fbUrl]);

  return null;
}
