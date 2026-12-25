import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

/** SQ | EN segmented switch, matching the mockup's header control. */
export default function LanguageSwitch({ className }: { className?: string }) {
  const { language, setLanguage, L } = useLanguage();
  return (
    <button
      type="button"
      translate="no"
      onClick={() => setLanguage(language === "sq" ? "en" : "sq")}
      aria-label={L("Ndrysho gjuhën", "Change language")}
      className={cn("notranslate inline-flex h-10 items-center gap-0.5 rounded-[10px] border border-border bg-white p-[3px] text-[13px] font-bold", className)}
    >
      <span className={cn("rounded-[7px] px-2.5 py-1.5 transition-colors", language === "sq" ? "bg-ink text-white" : "text-muted-foreground")}>SQ</span>
      <span className={cn("rounded-[7px] px-2.5 py-1.5 transition-colors", language === "en" ? "bg-ink text-white" : "text-muted-foreground")}>EN</span>
    </button>
  );
}
