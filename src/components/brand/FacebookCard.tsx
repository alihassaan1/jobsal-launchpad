import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { useSocialLinks } from "@/hooks/useSocialLinks";


function FbIcon({ size = 40 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path d="M13.4 19.5v-6h2l.3-2.4h-2.3V9.6c0-.7.2-1.2 1.2-1.2h1.2V6.3a16 16 0 0 0-1.8-.1c-1.8 0-3 1.1-3 3.1v1.8h-2v2.4h2v6h2.4z" fill="#FFFFFF" />
    </svg>
  );
}

/** Facebook follow card, used on the homepage, blog sidebar, and job pages. */
export default function FacebookCard({ compact = false, className, placement = "card" }: { compact?: boolean; className?: string; placement?: string }) {
  const { L } = useLanguage();
  const { social_facebook: fbUrl } = useSocialLinks();
  if (!fbUrl) return null;
  return (
    <div data-fb-placement={placement} className={cn("jx-lift relative flex flex-1 flex-col justify-center gap-3.5 overflow-hidden rounded-[20px] border border-border bg-white p-5", className)}>
      <span aria-hidden="true" className="absolute -bottom-16 -right-11 h-[130px] w-[130px] rounded-full bg-[#EAF2FE]" />
      <div className="relative flex items-center gap-3">
        <FbIcon size={compact ? 32 : 40} />
        <span className="flex flex-col">
          <strong className="text-base">{L("Bashkohuni me ne në Facebook", "Join us on Facebook")}</strong>
          <span className="text-[13px] text-ink-soft">
            <strong className="text-ink">4,000</strong> {L("persona e ndjekin tashmë", "people already follow")}
          </span>
        </span>
      </div>
      {!compact && (
        <p className="relative m-0 text-sm leading-relaxed text-ink-soft">
          {L(
            "Punë të reja, lajme punësimi dhe këshilla karriere çdo ditë në feed-in tuaj. Ndani një punë me një mik me një prekje.",
            "New jobs, hiring news and career tips in your feed every day. Share a job with a friend in one tap.",
          )}
        </p>
      )}
      <a
        href={fbUrl}
        target="_blank"
        rel="noreferrer"
        className="relative flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[#1877F2] text-[15px] font-semibold text-white no-underline"
      >
        {L("Ndiqni në Facebook", "Follow on Facebook")}
      </a>
    </div>
  );
}
