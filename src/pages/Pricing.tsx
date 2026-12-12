import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from "@/lib/router";
import { Check } from "lucide-react";
import { Helmet } from "react-helmet";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { LISTING_OPTIONS, MONTHLY_PACKAGES, CORPORATE_PACKAGES, URGENT_ADDON, eur, approxLek, VAT_NOTE, PAYPAL_NOTE } from "@/lib/pricingConfig";
import { cn } from "@/lib/utils";

const copy = {
  kicker: { sq: "Për punëdhënësit", en: "For employers" },
  heroTitle: { sq: "Punësoni në Shqipëri pa tarifën e agjencisë.", en: "Hire in Albania without the agency fee." },
  heroSubtitle: {
    sq: "Publikoni një punë në pesë minuta, merrni aplikime me CV të gatshme dhe menaxhoni çdo kandidat nga një panel. Njoftimi i parë standard çdo muaj është falas.",
    en: "Post a job in five minutes, get applications with a ready CV, and manage every candidate from one dashboard. Your first standard listing each month is free.",
  },
  postFree: { sq: "Publiko punë falas", en: "Post a job free" },
  seePrices: { sq: "Shiko çmimet", en: "See prices" },
  howItWorks: { sq: "Si funksionon", en: "How it works" },
  steps: [
    { sq: ["Krijoni faqen e kompanisë", "Shtoni logon, një përshkrim të shkurtër dhe ku punoni. Çdo punë që publikoni lidhet me këtë faqe."], en: ["Create your company page", "Add your logo, a short story and where you work. Every job you post links back to it."] },
    { sq: ["Publikoni punën", "Shkruajeni në shqip, anglisht ose në të dyja. Shfaqni pagën për të marrë më shumë aplikime."], en: ["Post the job", "Write it in Albanian, English or both. Show the salary to get more applications."] },
    { sq: ["Shqyrtoni dhe punësoni", "Lexoni CV-të, kaloni kandidatët në listën e shkurtër ose intervistë dhe kërkoni të tjerë në bazën e talenteve."], en: ["Review and hire", "Read CVs, move people to shortlist or interview, and search the talent pool for more."] },
  ],
  payPerJob: { sq: "Paguaj për punë", en: "Pay per job" },
  perJobSubtitle: { sq: "Çdo njoftim qëndron aktiv 30 ditë. Njoftimi i parë standard çdo muaj është falas.", en: "Every listing stays live for 30 days. Your first standard listing each month is free." },
  recommended: { sq: "E rekomanduar", en: "Recommended" },
  perJobSuffix: { sq: "/ punë", en: "/ job" },
  liveDays: { sq: "Aktiv për 30 ditë", en: "Live for 30 days" },
  dashboard: { sq: "Paneli i kandidatëve", en: "Applicant dashboard" },
  firstFree: { sq: "I pari çdo muaj falas", en: "First one each month free" },
  featuredDays: (d: number, sq: boolean) => (sq ? `I veçuar ${d} ditët e para` : `Featured for the first ${d}`),
  featuredAll: { sq: "E veçuar gjithë muajin", en: "Featured all month" },
  shownHome: { sq: "Shfaqet në faqen kryesore", en: "Shown on the homepage" },
  postFreeBtn: { sq: "Publiko falas", en: "Post free" },
  chooseThis: (name: string, sq: boolean) => (sq ? `Zgjidh ${name}` : `Choose ${name}`),
  monthlyTitle: { sq: "Punësoni shpesh? Merrni një paketë mujore.", en: "Hiring often? Take a monthly package." },
  pkgCol: { sq: "Paketa", en: "Package" },
  listingsCol: { sq: "Njoftime pune në muaj", en: "Job listings a month" },
  priceCol: { sq: "Çmimi në muaj", en: "Price a month" },
  choose: { sq: "Zgjidh →", en: "Choose →" },
  subscribe: { sq: "Abonohu →", en: "Subscribe →" },
  getStarted: { sq: "Fillo tani →", en: "Get started →" },
  corpKicker: { sq: "Ekipe më të mëdha", en: "Larger teams" },
  corpTitle: { sq: "Kontrata për 3, 6 ose 12 muaj", en: "Contracts for 3, 6 or 12 months" },
  corpSubtitle: { sq: "Një paketë e caktuar njoftimesh, faturë për financën tuaj dhe një person kontakti.", en: "A fixed bundle of listings, an invoice for your finance team, and one person to talk to." },
  askQuote: { sq: "Kërkoni ofertë", en: "Ask for a quote" },
  validMonths: (n: number, sq: boolean) => (sq ? `${n} muaj` : `${n} months`),
  listings: (n: number, sq: boolean) => (sq ? `${n} njoftime` : `${n} listings`),
  questions: { sq: "Pyetje", en: "Questions" },
  faqs: [
    { q: { sq: "A është vërtet falas njoftimi i parë?", en: "Is the first listing really free?" }, a: { sq: "Po. Njoftimi i parë standard çdo muaj kalendarik nuk kushton asgjë. Featured dhe Premium janë me pagesë.", en: "Yes. Your first standard listing each calendar month costs nothing. Featured and Premium are paid." } },
    { q: { sq: "Si aplikojnë kandidatët?", en: "How do candidates apply?" }, a: { sq: "Me CV-në e tyre në jobs.al ose një skedar të ngarkuar. Çdo aplikim e shihni në panelin tuaj.", en: "With their jobs.al CV or an uploaded file. You see every application in your dashboard." } },
    { q: { sq: "A mund të marr faturë?", en: "Can I get an invoice?" }, a: { sq: "Po. Lëshojmë faturë për çdo pagesë.", en: "Yes. We issue an invoice for every payment." } },
    { q: { sq: "A mund të reklamoj markën time, jo një punë?", en: "Can I advertise my brand, not a job?" }, a: { sq: "Po. Hapësirat e bannerave janë në faqen kryesore, faqet e punëve dhe blog. Na pyesni për data dhe çmime.", en: "Yes. Banner spaces run on the homepage, job pages and blog. Ask us for dates and prices." } },
  ],
  enterpriseTitle: { sq: "Enterprise", en: "Enterprise" },
  enterpriseDesc: {
    sq: "Për kompani me vëllime të mëdha rekrutimi: profile të shumta kompanish, koordinim i dedikuar dhe promovim i personalizuar.",
    en: "For high-volume hiring: multiple company profiles, dedicated coordination and custom promotion.",
  },
  ctaTitle: { sq: "Publikoni falas punën e parë këtë muaj.", en: "Post your first job this month for free." },
};

export default function Pricing() {
  const { user, userRole } = useAuth();
  const { language, L } = useLanguage();
  const sq = language === "sq";
  const [params] = useSearchParams();
  const [tab, setTab] = useState<"perjob" | "monthly">(params.get("view") === "monthly" ? "monthly" : "perjob");

  const postJobHref = user && userRole === "employer" ? "/dashboard" : "/auth?type=employer";
  const quoteMailto = `mailto:info@jobs.al?subject=${encodeURIComponent("Enterprise plan inquiry / Kërkesë për planin Enterprise")}`;

  return (
    <>
      <Helmet>
        <title>{sq ? "Çmimet për punëdhënës | Jobs.al" : "Employer Pricing | Jobs.al"}</title>
        <meta name="description" content={sq
          ? "Publiko pune në Jobs.al: njoftimi i parë falas çdo muaj, opsione të veçuara dhe paketa mujore për rekrutim në Shqipëri."
          : "Post jobs on Jobs.al: first listing free each month, featured options and monthly recruitment packages in Albania."} />
        <link rel="canonical" href="https://jobs.al/pricing" />
        <meta property="og:title" content={sq ? "Çmimet për punëdhënës | Jobs.al" : "Employer Pricing | Jobs.al"} />
        <meta property="og:description" content={sq ? "Zgjidh planin e duhur për rekrutimin tënd." : "Affordable recruitment solutions for businesses of all sizes."} />
      </Helmet>

      <div className="flex min-h-screen flex-col bg-background">
        <Navigation />

        {/* Hero */}
        <section className="bg-ink text-white">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-14 px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-24">
            <div className="flex flex-[999_1_560px] flex-col gap-6">
              <span className="text-[13px] font-bold uppercase tracking-[1.2px] text-[#FF8A8F]">{L(copy.kicker.sq, copy.kicker.en)}</span>
              <h1 className="m-0 font-display text-5xl leading-[1.02] tracking-[-2px] sm:text-6xl">{L(copy.heroTitle.sq, copy.heroTitle.en)}</h1>
              <p className="m-0 max-w-[560px] text-lg leading-relaxed text-[#C9CBD0]">{L(copy.heroSubtitle.sq, copy.heroSubtitle.en)}</p>
              <div className="flex flex-wrap gap-3">
                <Link to={postJobHref} className="flex h-14 items-center rounded-xl bg-brand-red px-7 font-semibold text-white hover:bg-brand-dark">
                  {L(copy.postFree.sq, copy.postFree.en)}
                </Link>
                <a href="#pricing" className="flex h-14 items-center rounded-xl border border-[#3A3D45] px-7 font-semibold text-white">
                  {L(copy.seePrices.sq, copy.seePrices.en)}
                </a>
              </div>
            </div>
            <div aria-hidden="true" className="hidden flex-1 basis-[400px] flex-col gap-3.5 rounded-[20px] bg-white p-6 text-ink shadow-[0_30px_60px_rgba(0,0,0,.35)] sm:flex">
              <div className="flex items-center justify-between">
                <strong className="text-base">{L("Data Analyst · kandidatët", "Data Analyst · applicants")}</strong>
                <span className="text-[13px] text-muted-foreground">{L("Aktiv", "Live")}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[13px] text-ink-soft">
                <div className="rounded-xl bg-paper p-3"><strong className="block text-[22px] text-ink">{L("Të reja", "New")}</strong>{L("për t'u parë", "to review")}</div>
                <div className="rounded-xl bg-paper p-3"><strong className="block text-[22px] text-ink">{L("Lista e shkurtër", "Shortlist")}</strong>{L("për intervistë", "for interview")}</div>
                <div className="rounded-xl bg-[#E9F6EE] p-3"><strong className="block text-[22px] text-[#1F6B3E]">{L("Të punësuar", "Hired")}</strong>{L("e mbyllur", "closed")}</div>
              </div>
              <div className="flex flex-col gap-2">
                {[{ bg: "#EAF1FB", w: "50%" }, { bg: "#FFF3DF", w: "42%" }, { bg: "#E9F6EE", w: "56%" }].map((row, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-xl border border-border p-3">
                    <span className="h-9 w-9 shrink-0 rounded-full" style={{ background: row.bg }} />
                    <span className="flex flex-1 flex-col gap-1.5">
                      <span className="h-2 rounded bg-ink" style={{ width: row.w }} />
                      <span className="h-1.5 w-2/3 rounded bg-border" />
                    </span>
                    <span className="shrink-0 rounded-md bg-[#FCEDEE] px-2 py-1 text-xs font-semibold text-[#A8141F]">CV</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-24">
          <h2 className="reveal m-0 mb-10 font-display text-3xl tracking-[-1.2px] sm:text-4xl">{L(copy.howItWorks.sq, copy.howItWorks.en)}</h2>
          <div className="grid gap-6 sm:grid-cols-3">
            {copy.steps.map((step, i) => (
              <div key={i} className="reveal flex flex-col gap-3 border-t-2 border-ink pt-5">
                <span className="font-display text-sm font-bold text-brand-red">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="m-0 text-xl">{L(step.sq[0], step.en[0])}</h3>
                <p className="m-0 text-[15px] leading-relaxed text-ink-soft">{L(step.sq[1], step.en[1])}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-y border-border bg-paper">
          <div className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-24">
            <div className="mb-8 flex items-center justify-center">
              <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-white p-1">
                <button onClick={() => setTab("perjob")} className={cn("rounded-lg px-5 py-2 text-sm font-semibold", tab === "perjob" ? "bg-ink text-white" : "text-ink-soft")}>
                  {L(copy.payPerJob.sq, copy.payPerJob.en)}
                </button>
                <button onClick={() => setTab("monthly")} className={cn("rounded-lg px-5 py-2 text-sm font-semibold", tab === "monthly" ? "bg-ink text-white" : "text-ink-soft")}>
                  {L("Paketa mujore", "Monthly packages")}
                </button>
              </div>
            </div>

            {tab === "perjob" ? (
              <>
                <div className="reveal mb-10 flex max-w-[680px] flex-col gap-3">
                  <h2 className="m-0 font-display text-4xl tracking-[-1.4px]">{L(copy.payPerJob.sq, copy.payPerJob.en)}</h2>
                  <p className="m-0 text-lg leading-relaxed text-ink-soft">{L(copy.perJobSubtitle.sq, copy.perJobSubtitle.en)}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {LISTING_OPTIONS.map((o) => (
                    <div
                      key={o.key}
                      className={cn(
                        "reveal relative flex flex-col gap-5 rounded-[20px] p-8",
                        o.recommended ? "bg-ink text-white" : "border border-border bg-white"
                      )}
                    >
                      {o.recommended && (
                        <span className="absolute right-6 top-6 rounded-full bg-brand-red px-2.5 py-1 text-xs font-bold">{L(copy.recommended.sq, copy.recommended.en)}</span>
                      )}
                      <div>
                        <h3 className="m-0 mb-1.5 text-xl">{o.name}</h3>
                        <span className={cn("text-[15px]", o.recommended ? "text-[#C9CBD0]" : "text-muted-foreground")}>
                          {o.key === "featured_job" ? L("Në krye të kërkimit", "Top of search") : o.key === "premium_job" ? L("E veçuar gjithë muajin", "Featured the whole month") : L("Një njoftim i thjeshtë në kërkim", "A clean listing in search")}
                        </span>
                      </div>
                      <div className="font-display">
                        <strong className="text-5xl tracking-[-1.6px]">{eur(o.amount_cents)}</strong>
                        <span className={cn("text-base", o.recommended ? "text-[#C9CBD0]" : "text-muted-foreground")}> {L(copy.perJobSuffix.sq, copy.perJobSuffix.en)}</span>
                        <p className={cn("mt-1 text-sm", o.recommended ? "text-[#C9CBD0]" : "text-muted-foreground")}>{approxLek(o.amount_cents)}</p>
                      </div>
                      <div className="flex flex-1 flex-col gap-2.5 text-[15px]">
                        <span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#1F8A4C]" />{L(copy.liveDays.sq, copy.liveDays.en)}</span>
                        <span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#1F8A4C]" />{L(copy.dashboard.sq, copy.dashboard.en)}</span>
                        {o.featured_days >= 30 ? (
                          <span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#1F8A4C]" />{L(copy.featuredAll.sq, copy.featuredAll.en)}</span>
                        ) : o.featured_days > 0 ? (
                          <span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#1F8A4C]" />{copy.featuredDays(o.featured_days, sq)}</span>
                        ) : (
                          <span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#1F8A4C]" />{L(copy.firstFree.sq, copy.firstFree.en)}</span>
                        )}
                        {o.featured_days > 0 && <span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#1F8A4C]" />{L(copy.shownHome.sq, copy.shownHome.en)}</span>}
                        {o.featured_days >= 30 && <span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-[#1F8A4C]" />{L(`Shtoni "Punësim urgjent" për ${eur(URGENT_ADDON.amount_cents)}`, `Add "Urgent hiring" for ${eur(URGENT_ADDON.amount_cents)}`)}</span>}
                      </div>
                      <Link
                        to={postJobHref}
                        className={cn(
                          "mt-auto flex h-[52px] items-center justify-center rounded-xl font-semibold",
                          o.recommended ? "bg-brand-red text-white" : "border border-ink text-ink"
                        )}
                      >
                        {o.key === "standard_listing" ? L(copy.postFreeBtn.sq, copy.postFreeBtn.en) : copy.chooseThis(o.name, sq)}
                      </Link>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-6">
                <div className="reveal max-w-[680px]">
                  <h2 className="m-0 font-display text-3xl tracking-[-1px]">{L(copy.monthlyTitle.sq, copy.monthlyTitle.en)}</h2>
                </div>
                <div className="reveal overflow-x-auto rounded-[20px] border border-border bg-white">
                  <table className="w-full min-w-[640px] border-collapse text-base">
                    <thead>
                      <tr className="text-left text-sm text-muted-foreground">
                        <th scope="col" className="px-7 py-[18px] font-semibold">{L(copy.pkgCol.sq, copy.pkgCol.en)}</th>
                        <th scope="col" className="px-7 py-[18px] font-semibold">{L(copy.listingsCol.sq, copy.listingsCol.en)}</th>
                        <th scope="col" className="px-7 py-[18px] font-semibold">{L(copy.priceCol.sq, copy.priceCol.en)}</th>
                        <th scope="col" className="px-7 py-[18px]" />
                      </tr>
                    </thead>
                    <tbody>
                      {MONTHLY_PACKAGES.map((p) => (
                        <tr key={p.key} className={cn("border-t border-border", p.recommended && "bg-[#FFFDF7]")}>
                          <th scope="row" className="px-7 py-5 text-left font-semibold">
                            {p.name}
                            {p.recommended && <span className="ml-1.5 rounded-md bg-[#FFF3DF] px-2 py-1 text-xs font-bold text-[#8A5300]">{L(copy.recommended.sq, copy.recommended.en)}</span>}
                          </th>
                          <td className="px-7 py-5">{p.listing_credits}</td>
                          <td className="px-7 py-5 font-semibold">{eur(p.amount_cents)}{L(" /muaj", " /mo")}</td>
                          <td className="px-7 py-3 text-right">
                            <Link to={user && userRole === "employer" ? `/subscribe/${p.key}` : postJobHref} className="font-semibold text-brand-red">
                              {user && userRole === "employer" ? L(copy.subscribe.sq, copy.subscribe.en) : L(copy.getStarted.sq, copy.getStarted.en)}
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="m-0 text-sm text-ink-soft">{L(VAT_NOTE.sq, VAT_NOTE.en)}. {L(PAYPAL_NOTE.sq, PAYPAL_NOTE.en)}.</p>

                {/* Corporate packages */}
                <section className="reveal mt-10 flex flex-wrap gap-12 border-t border-border pt-14" aria-labelledby="corporate-packages">
                  <div className="flex flex-[1_1_360px] flex-col gap-4">
                    <span className="text-[13px] font-bold uppercase tracking-[1.2px] text-brand-red">{L(copy.corpKicker.sq, copy.corpKicker.en)}</span>
                    <h2 id="corporate-packages" className="m-0 font-display text-4xl leading-[1.08] tracking-[-1.2px]">{L(copy.corpTitle.sq, copy.corpTitle.en)}</h2>
                    <p className="m-0 text-[17px] leading-relaxed text-ink-soft">{L(copy.corpSubtitle.sq, copy.corpSubtitle.en)}</p>
                    <a href={quoteMailto} className="flex h-[52px] w-fit items-center rounded-xl bg-ink px-6 font-semibold text-white">{L(copy.askQuote.sq, copy.askQuote.en)}</a>
                  </div>
                  <div className="grid flex-[2_1_560px] grid-cols-1 gap-3 sm:grid-cols-3">
                    {CORPORATE_PACKAGES.map((p) => (
                      <div key={p.key} className={cn("flex flex-col gap-2 rounded-2xl p-6", p.bestValue ? "border-2 border-ink" : "border border-border")}>
                        <strong className="text-lg">{L(p.label.sq, p.label.en)}</strong>
                        <span className="text-sm text-muted-foreground">{copy.validMonths(p.duration_months ?? 0, sq)} · {copy.listings(p.listing_credits, sq)}</span>
                        <span className="mt-2 font-display text-[30px] font-bold">{eur(p.amount_cents)}</span>
                        {p.bestValue && p.savePct > 0 && <span className="text-sm font-medium text-brand-red">{L(`kurseni ${p.savePct}%`, `save ${p.savePct}%`)}</span>}
                      </div>
                    ))}
                  </div>
                </section>

                <div className="reveal flex flex-col gap-2 rounded-2xl border border-border p-6 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <strong className="text-xl">{L(copy.enterpriseTitle.sq, copy.enterpriseTitle.en)}</strong>
                    <p className="mt-1 max-w-xl text-sm text-ink-soft">{L(copy.enterpriseDesc.sq, copy.enterpriseDesc.en)}</p>
                  </div>
                  <a href={quoteMailto} className="flex h-11 shrink-0 items-center rounded-[10px] border border-border px-5 font-semibold text-ink">{L(copy.askQuote.sq, copy.askQuote.en)}</a>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-24">
          <div className="flex flex-wrap gap-12">
            <h2 className="reveal m-0 flex-[1_1_300px] font-display text-4xl tracking-[-1.2px]">{L(copy.questions.sq, copy.questions.en)}</h2>
            <div className="reveal flex-[2_1_560px]">
              {copy.faqs.map((f, i) => (
                <details key={i} open={i === 0} className="border-t border-border py-5 first:border-t-0">
                  <summary className="min-h-[28px] cursor-pointer text-lg font-semibold">{L(f.q.sq, f.q.en)}</summary>
                  <p className="m-0 mt-3 text-base leading-relaxed text-ink-soft">{L(f.a.sq, f.a.en)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-[1240px] px-4 pb-16 min-[640px]:px-6 lg:px-8 lg:pb-24">
          <div className="reveal flex flex-wrap items-center justify-between gap-8 rounded-[28px] bg-brand-red p-10 text-white sm:p-14">
            <h2 className="m-0 max-w-[620px] font-display text-3xl tracking-[-1.2px] sm:text-4xl">{L(copy.ctaTitle.sq, copy.ctaTitle.en)}</h2>
            <Link to={postJobHref} className="flex h-14 items-center whitespace-nowrap rounded-xl bg-white px-7 font-bold text-[#A8141F]">
              {L(copy.postFree.sq, copy.postFree.en)}
            </Link>
          </div>
        </section>

        <Footer />
      </div>
    </>
  );
}
