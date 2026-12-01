import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { embedDocument, pickBanner, placementInfo, type BannerPlacement, type SiteBanner } from "@/lib/banners";

// Class and attribute names avoid words like "ad" or "banner" so ad blockers don't hide the house slots.
const counted = new Set<string>();

function track(id: string, event: "impression" | "click") {
  supabase.rpc("track_banner_event", { _banner_id: id, _event: event }).then(() => {}, () => {});
}

interface Props {
  placement: BannerPlacement;
  className?: string;
}

/** Shows the highest-priority live banner for a placement, or nothing when none is live. */
export default function BannerSlot({ placement, className = "" }: Props) {
  const { language } = useLanguage();
  const { data } = useQuery({
    queryKey: ["site-slot", placement],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_banners")
        .select("id, name, kind, placement, image_url, mobile_image_url, link_url, alt_text, embed_code, embed_height, priority, show_sponsored_label")
        .eq("placement", placement);
      if (error) throw error;
      return (data ?? []) as unknown as SiteBanner[];
    },
    staleTime: 5 * 60 * 1000,
  });

  // Picked once per mount, so a tie rotates between page views but doesn't flicker.
  const banner = useMemo(() => pickBanner(data ?? []), [data]);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  // Count a view once the slot is at least half on screen (once per page load).
  useEffect(() => {
    const el = box.current;
    if (!banner || !el) return;
    const key = `${banner.id}:${location.pathname}`;
    if (counted.has(key)) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          counted.add(key);
          track(banner.id, "impression");
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [banner]);

  // Clicks inside a sandboxed embed can't be seen directly; the page losing focus to the frame is the signal.
  useEffect(() => {
    if (!banner || banner.kind !== "embed") return;
    const onBlur = () => {
      setTimeout(() => {
        if (document.activeElement === frame.current) track(banner.id, "click");
      }, 0);
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [banner]);

  if (!banner) return null;
  const label = language === "sq" ? "Sponsorizuar" : "Sponsored";
  const height = banner.embed_height || placementInfo(placement)?.embedHeight || 250;

  return (
    <div ref={box} className={`jx-slot ${className}`} data-slot={placement}>
      {banner.show_sponsored_label && (
        <div className="mb-1 text-right text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      )}
      {banner.kind === "image" && banner.image_url && banner.link_url ? (
        <a
          href={banner.link_url}
          target="_blank"
          rel="sponsored noopener noreferrer"
          onClick={() => track(banner.id, "click")}
          className="block overflow-hidden rounded-xl"
        >
          <picture>
            {banner.mobile_image_url && <source media="(max-width: 640px)" srcSet={banner.mobile_image_url} />}
            <img
              src={banner.image_url}
              alt={banner.alt_text || banner.name}
              loading="lazy"
              className="block h-auto w-full"
            />
          </picture>
        </a>
      ) : banner.kind === "embed" && banner.embed_code ? (
        <iframe
          ref={frame}
          title={banner.alt_text || banner.name}
          srcDoc={embedDocument(banner.embed_code)}
          // No allow-same-origin: third-party code can't read jobs.al cookies, storage or the page.
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
          loading="lazy"
          scrolling="no"
          className="block w-full rounded-xl border-0"
          style={{ height }}
        />
      ) : null}
    </div>
  );
}
