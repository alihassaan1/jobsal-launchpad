import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { KilimFill } from "./Kilim";
import { cn } from "@/lib/utils";

const FIELDS = [
  { sq: "Të gjitha fushat", en: "All fields" },
  { sq: "Teknologji", en: "Technology" },
  { sq: "Mikpritje & turizëm", en: "Hospitality & tourism" },
  { sq: "Shitje", en: "Sales" },
  { sq: "Financa & kontabilitet", en: "Finance & accounting" },
  { sq: "Marketing", en: "Marketing" },
];

/**
 * The weekly job-alert / newsletter capture form, styled as the dark card from
 * the mockup. Posts to the `subscribe` edge function, which sends a
 * confirmation email (double opt-in) before the address goes live.
 */
export default function JobAlertCard({ className }: { className?: string }) {
  const { L, language } = useLanguage();
  const [email, setEmail] = useState("");
  const [field, setField] = useState(FIELDS[0].en);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("sending");
    const { error } = await supabase.functions.invoke("subscribe", {
      body: { email: email.trim(), field, language, source: "job_alert" },
    });
    setStatus(error ? "error" : "sent");
  };

  return (
    <form
      aria-label={L("Email javor me punë", "Weekly jobs email")}
      onSubmit={submit}
      className={cn("relative flex flex-col gap-[18px] overflow-hidden rounded-[28px] bg-ink p-10 text-white", className)}
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-80 w-80 opacity-[.14]">
        <KilimFill />
      </div>
      <span className="relative text-[13px] font-bold uppercase tracking-[1.2px] text-[#FF8A8F]">{L("Email javor me punë", "Weekly jobs email")}</span>
      <h2 className="relative m-0 max-w-[520px] text-[32px] leading-[1.1] min-[640px]:text-[36px]">
        {L("Punët më të mira të reja në Shqipëri, çdo të hënë.", "The best new jobs in Albania, every Monday.")}
      </h2>
      {status === "sent" ? (
        <p className="relative m-0 max-w-[520px] text-base leading-relaxed text-[#C9CBD0]">
          {L("Faleminderit! Kontrolloni email-in tuaj për të konfirmuar.", "Thanks! Check your inbox to confirm.")}
        </p>
      ) : (
        <>
          <p className="relative m-0 max-w-[520px] text-base leading-relaxed text-[#C9CBD0]">
            {L(
              "Zgjidh fushën dhe qytetin. Një email në javë, falas, dhe mund të ndalosh kur të duash.",
              "Pick your field and city. One email a week, free, and you can stop anytime.",
            )}
          </p>
          <div className="relative flex flex-wrap gap-2.5">
            <label className="flex-[2_1_220px]">
              <span className="sr-only">{L("Email", "Email")}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-[52px] w-full rounded-xl border border-[#3A3D45] bg-[#22252C] px-4 text-base text-white placeholder:text-[#8A8D94]"
              />
            </label>
            <label className="flex-[1_1_160px]">
              <span className="sr-only">{L("Fusha", "Field")}</span>
              <select
                value={field}
                onChange={(e) => setField(e.target.value)}
                className="h-[52px] w-full rounded-xl border border-[#3A3D45] bg-[#22252C] px-3 text-base text-white"
              >
                {FIELDS.map((f) => (
                  <option key={f.en} value={f.en}>{L(f.sq, f.en)}</option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={status === "sending"}
              className="h-[52px] shrink-0 rounded-xl bg-brand-red px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {status === "sending" ? L("Duke dërguar…", "Sending…") : L("Abonohu", "Subscribe")}
            </button>
          </div>
          {status === "error" && (
            <span className="relative text-[13px] text-[#FF8A8F]">{L("Diçka shkoi keq, provo përsëri.", "Something went wrong, please try again.")}</span>
          )}
          <span className="relative text-xs text-[#9DA1A9]">
            {L("Fillimisht dërgojmë një email konfirmimi. Shihni politikën e privatësisë.", "We send a confirmation email first. See our privacy policy.")}
          </span>
        </>
      )}
    </form>
  );
}
