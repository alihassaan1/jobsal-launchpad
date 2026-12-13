import { useEffect } from "react";
import { Helmet } from "react-helmet";
import { Link } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import Navigation from "@/components/Navigation";
import ResumeThumbnail from "@/components/resume-templates/ResumeThumbnail";
import { RESUME_TEMPLATES, SAMPLE_RESUME } from "@/components/resume-templates/registry";
import { useEnabledTemplates } from "@/hooks/useResumeAISettings";

const Tick = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="2.4" className="shrink-0">
    <path d="m5 12 4 4 10-10" />
  </svg>
);

const FEATURES = [
  {
    bg: "#FCEDEE", stroke: "#CF1F2A",
    icon: <path d="M12 3l1.8 4.8L18.6 9.6l-4.8 1.8L12 16.2l-1.8-4.8L5.4 9.6l4.8-1.8z" />,
    t: ["Ndihmë me shkrim nga AI", "AI writing help"],
    d: ["Përmirësoni përmbledhjen dhe përvojën me një klikim, në shqip ose anglisht.", "Improve your summary and experience in one click, in Albanian or English."],
  },
  {
    bg: "#EAF1FB", stroke: "#1D4F91",
    icon: <path d="M12 16V4m0 0-5 5m5-5 5 5M4 20h16" />,
    t: ["Importoni CV-në e vjetër", "Import your old CV"],
    d: ["Ngarkoni PDF, Word ose tekst dhe fushat plotësohen vetë. Pastaj vetëm e rregulloni.", "Upload a PDF, Word or text file and the fields fill themselves. Then just tidy it up."],
  },
  {
    bg: "#FFF3DF", stroke: "#8A5300",
    icon: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    t: ["Modele profesionale", "Professional templates"],
    d: ["Modele të thjeshta që lexohen mirë nga sistemet ATS, dhe modele me foto.", "Clean layouts that ATS systems read correctly, plus layouts with a photo."],
  },
  {
    bg: "#E9F6EE", stroke: "#1F6B3E",
    icon: <path d="M12 4v12m0 0-5-5m5 5 5-5M4 20h16" />,
    t: ["Shkarkim PDF", "PDF download"],
    d: ["Një PDF i pastër, gati për email ose për ta printuar.", "A clean PDF, ready to email or print."],
  },
  {
    bg: "#F3ECFA", stroke: "#5B2E8A",
    icon: <><circle cx="12" cy="12" r="3" /><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /></>,
    t: ["Punëdhënësit ju gjejnë", "Employers can find you"],
    d: ["Nëse e aktivizoni, CV-ja shfaqet te kompanitë që kërkojnë kandidatë. Ju vendosni.", "If you switch it on, your CV shows up for companies searching for candidates. You decide."],
  },
  {
    bg: "#EEF0F3", stroke: "#4A4F59",
    icon: <path d="M5 12h14m-6-6 6 6-6 6" />,
    t: ["Aplikim me një klikim", "One-click applications"],
    d: ["Përdorni CV-në e ruajtur për çdo punë në jobs.al, pa e ngarkuar sërish.", "Use your saved CV for any job on jobs.al without uploading it again."],
  },
];

const STEPS = [
  { t: ["Zgjidhni një model", "Pick a template"], d: ["Të thjeshta për sistemet ATS ose me foto. Mund ta ndërroni kur të doni pa humbur tekstin.", "Simple layouts for ATS systems, or ones with a photo. Switch any time without losing your text."] },
  { t: ["Shkruani me ndihmën e AI", "Write it with AI help"], d: ["Shtoni përvojën, shkollimin dhe aftësitë. AI ju sugjeron përmbledhjen dhe rreshtat e përvojës.", "Add your experience, education and skills. AI suggests your summary and experience lines."] },
  { t: ["Shkarkoni dhe aplikoni", "Download and apply"], d: ["Ruajeni si PDF, ose aplikoni direkt për punët në jobs.al me CV-në e ruajtur.", "Save it as a PDF, or apply straight to jobs on jobs.al with your saved CV."] },
];

const FAQS = [
  { q: ["A është falas?", "Is it free?"], a: ["Po. Krijimi, ndihma nga AI dhe shkarkimi në PDF janë falas.", "Yes. Building your CV, the AI help and the PDF download are all free."] },
  { q: ["Në çfarë formati e shkarkoj?", "What format do I download?"], a: ["Në PDF. Mund të importoni CV-në tuaj ekzistuese nga PDF, Word ose tekst.", "PDF. You can import your existing CV from a PDF, Word or text file."] },
  { q: ["A e shohin punëdhënësit CV-në time?", "Do employers see my CV?"], a: ["Vetëm kompanitë ku aplikoni, ose të gjithë punëdhënësit nëse e bëni profilin të dukshëm. E ndryshoni kur të doni.", "Only the companies you apply to, or all employers if you make your profile visible. You can change that any time."] },
  { q: ["A mund ta ndryshoj më vonë?", "Can I edit it later?"], a: ["Po. CV-të tuaja ruhen te llogaria juaj dhe mund t'i ndryshoni ose t'i shkarkoni sërish.", "Yes. Your CVs are saved in your account, and you can edit or download them again."] },
];

export default function ResumeBuilderLanding() {
  const { templates: enabledTemplates } = useEnabledTemplates();
  const { language, L } = useLanguage();
  const sq = language === "sq";
  const pick = (pair: string[]) => (sq ? pair[0] : pair[1]);
  const pageUrl = sq ? "https://jobs.al/ai-resume-builder" : "https://jobs.al/en/ai-resume-builder";

  useEffect(() => {
    void supabase.from("analytics").insert({
      event_type: sq ? "resume_builder_al_page_view" : "resume_builder_en_page_view",
      event_data: { page: "/ai-resume-builder", language: sq ? "sq" : "en" },
    });
  }, [sq]);

  const trackCta = (destination: string) => {
    void supabase.from("analytics").insert({
      event_type: sq ? "resume_builder_al_cta_click" : "resume_builder_en_cta_click",
      event_data: { destination, utm_source: sq ? "resume_builder_al" : "resume_builder_en", language: sq ? "sq" : "en" },
    });
  };

  const title = L("Krijuesi falas i CV-së me AI | Krijo CV profesionale online | Jobs.al", "Free AI CV Builder | Create a Professional CV Online | Jobs.al");
  const description = L(
    "Krijo CV-në online falas me ndihmën e AI. Modele të përshtatshme për ATS, shkarkim PDF, shqip ose anglisht, dhe aplikim me një klikim për punë në Shqipëri.",
    "Build your CV online for free with AI help. ATS-friendly templates, PDF download, Albanian or English, and one-click applications to jobs in Albania.",
  );

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="keywords" content="krijo cv, cv online falas, resume builder, AI CV maker, free resume builder, online CV builder, ATS resume, cv shqip, build resume albania, job apply albania" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:image" content="https://jobs.al/og-image.jpg" />
        <link rel="canonical" href={pageUrl} />
        <link rel="alternate" hrefLang="sq" href="https://jobs.al/ai-resume-builder" />
        <link rel="alternate" hrefLang="en" href="https://jobs.al/en/ai-resume-builder" />
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "Jobs.al AI CV Builder",
            applicationCategory: "BusinessApplication",
            offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
            operatingSystem: "Web",
            url: pageUrl,
            inLanguage: ["sq", "en"],
            featureList: "AI writing help, CV import from PDF or Word, ATS-friendly templates, PDF download, employer visibility",
          })}
        </script>
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQS.map((f) => ({ "@type": "Question", name: pick(f.q), acceptedAnswer: { "@type": "Answer", text: pick(f.a) } })),
          })}
        </script>
      </Helmet>

      <div className="bg-background text-ink">
        <Navigation />
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border bg-paper">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-14 px-4 pb-16 pt-14 min-[640px]:px-6 lg:px-8 lg:pb-20 lg:pt-[88px]">
            <div className="flex flex-[999_1_540px] flex-col gap-6">
              <span className="text-[13px] font-bold uppercase tracking-[1.2px] text-brand-red">{L("Krijuesi falas i CV-së", "Free CV builder")}</span>
              <h1 className="m-0 font-display text-[40px] leading-[1.02] tracking-[-1.4px] sm:text-[64px] sm:tracking-[-2.2px]">
                {L("Një CV që ju sjell intervistën.", "A CV that gets you the interview.")}
              </h1>
              <p className="m-0 max-w-[560px] text-lg leading-relaxed text-ink-soft sm:text-[19px]">
                {L(
                  "Zgjidhni një model, shkruani me ndihmën e AI dhe shkarkojeni si PDF. Pastaj aplikoni për punë në jobs.al me një klikim.",
                  "Pick a template, write it with AI help and download it as a PDF. Then apply for jobs on jobs.al in one click.",
                )}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link to="/resume-builder" onClick={() => trackCta("/resume-builder")} className="flex h-14 items-center rounded-xl bg-brand-red px-7 text-[17px] font-semibold text-white hover:bg-brand-dark">
                  {L("Krijo CV-në time", "Build my CV")}
                </Link>
                <a href="#templates" className="flex h-14 items-center rounded-xl border border-ink px-7 text-[17px] font-semibold text-ink">
                  {L("Shiko modelet", "See the templates")}
                </a>
              </div>
              <div className="flex flex-wrap gap-5 text-sm text-ink-soft">
                <span className="flex items-center gap-2"><Tick />{L("Falas", "Free")}</span>
                <span className="flex items-center gap-2"><Tick />{L("Shqip ose anglisht", "Albanian or English")}</span>
                <span className="flex items-center gap-2"><Tick />{L("Shkarkim PDF", "PDF download")}</span>
              </div>
            </div>

            <div aria-hidden="true" className="relative hidden min-h-[440px] flex-[1_1_400px] sm:block">
              <div className="absolute left-10 top-[30px] h-[400px] w-[300px] -rotate-[5deg] rounded-2xl border border-border bg-white shadow-[0_20px_50px_rgba(22,24,29,.10)]" />
              <div className="jx-drift absolute left-[90px] top-0 flex h-[420px] w-[320px] flex-col gap-3.5 rounded-2xl border border-border bg-white p-7 shadow-[0_30px_60px_rgba(22,24,29,.16)]">
                <div className="flex items-center gap-3">
                  <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#FCEDEE] font-bold text-[#A8141F]">EH</span>
                  <span className="flex flex-1 flex-col gap-1.5"><span className="h-3 w-[70%] rounded bg-ink" /><span className="h-2 w-[45%] rounded bg-brand-red" /></span>
                </div>
                <span className="h-px bg-border" />
                <span className="h-2 w-[34%] rounded bg-ink" />
                <span className="h-[7px] w-full rounded bg-border" />
                <span className="h-[7px] w-[92%] rounded bg-border" />
                <span className="h-[7px] w-[80%] rounded bg-border" />
                <span className="mt-1.5 h-2 w-[40%] rounded bg-ink" />
                <span className="h-[7px] w-[96%] rounded bg-border" />
                <span className="h-[7px] w-[70%] rounded bg-border" />
                <div className="mt-1.5 flex flex-wrap gap-1.5"><span className="h-[22px] w-16 rounded-md bg-paper" /><span className="h-[22px] w-[50px] rounded-md bg-paper" /><span className="h-[22px] w-[72px] rounded-md bg-paper" /></div>
              </div>
              <div className="absolute bottom-9 right-0 flex w-[250px] flex-col gap-2 rounded-2xl bg-ink px-[18px] py-4 text-white shadow-[0_20px_40px_rgba(22,24,29,.25)]">
                <span className="text-xs font-bold uppercase tracking-[.8px] text-[#FF8A8F]">{L("Sugjerim nga AI", "AI suggestion")}</span>
                <span className="text-sm leading-snug text-[#E6E7EA]">
                  {L("\"Menaxhova fushata për 12 klientë dhe rrita shitjet online me 30%.\"", "\"Managed campaigns for 12 clients and grew online sales by 30%.\"")}
                </span>
                <span className="self-start rounded-md bg-brand-red px-2.5 py-1 text-xs font-bold">{L("Përdore", "Use it")}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Import strip */}
        <section className="mx-auto max-w-[1240px] px-4 pt-8 min-[640px]:px-6 lg:px-8">
          <div className="reveal flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-[20px] border border-dashed border-[#D3D0CA] px-7 py-6">
            <span className="flex items-center gap-3.5">
              <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF1FB]">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1D4F91" strokeWidth="2"><path d="M12 16V4m0 0-5 5m5-5 5 5M4 20h16" /></svg>
              </span>
              <span className="flex flex-col gap-0.5">
                <strong className="text-[17px]">{L("Keni tashmë një CV?", "Already have a CV?")}</strong>
                <span className="text-[15px] text-ink-soft">{L("Ngarkoni PDF ose Word dhe ne i plotësojmë fushat për ju.", "Upload a PDF or Word file and we fill in the fields for you.")}</span>
              </span>
            </span>
            <Link to="/resume-builder?import=1" onClick={() => trackCta("/resume-builder?import=1")} className="flex h-12 items-center rounded-xl bg-ink px-[22px] font-semibold text-white">
              {L("Ngarko CV-në", "Upload my CV")}
            </Link>
          </div>
        </section>

        {/* Steps */}
        <section className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-[88px]">
          <h2 className="reveal m-0 mb-10 font-display text-3xl tracking-[-1.2px] sm:text-[44px] sm:tracking-[-1.4px]">{L("Gati në tre hapa", "Ready in three steps")}</h2>
          <div className="grid gap-6 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={i} className="reveal flex flex-col gap-2.5 border-t-2 border-ink pt-5">
                <span className="font-display text-sm font-bold text-brand-red">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="m-0 text-[22px]">{pick(s.t)}</h3>
                <p className="m-0 text-base leading-relaxed text-ink-soft">{pick(s.d)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section className="border-y border-border bg-paper">
          <div className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-[88px]">
            <h2 className="reveal m-0 mb-10 max-w-[680px] font-display text-3xl tracking-[-1.2px] sm:text-[44px] sm:tracking-[-1.4px]">{L("Gjithçka që ju duhet, falas", "Everything you need, free")}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, i) => (
                <div key={i} className="reveal flex flex-col gap-2.5 rounded-[20px] border border-border bg-white p-7">
                  <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: f.bg }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={f.stroke} strokeWidth="2">{f.icon}</svg>
                  </span>
                  <h3 className="m-0 text-[19px]">{pick(f.t)}</h3>
                  <p className="m-0 text-[15px] leading-relaxed text-ink-soft">{pick(f.d)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Templates (real renders of the builder's templates) */}
        <section id="templates" className="mx-auto max-w-[1240px] scroll-mt-20 px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-[88px]">
          <div className="reveal mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="m-0 font-display text-3xl tracking-[-1.2px] sm:text-[44px] sm:tracking-[-1.4px]">{L("Zgjidhni një model", "Choose a template")}</h2>
            <Link to="/resume-templates" className="font-semibold text-brand-red hover:text-brand-dark">{L("Shiko modelet nga afër →", "See the templates up close →")}</Link>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {enabledTemplates.map((t) => (
              <Link key={t.slug} to={`/resume-builder?template=${t.slug}`} onClick={() => trackCta(`/resume-builder?template=${t.slug}`)} className="reveal group flex flex-col gap-2.5 text-ink">
                <span className="block overflow-hidden rounded-2xl border border-border bg-white transition-shadow group-hover:shadow-[0_16px_40px_rgba(22,24,29,.10)]">
                  <ResumeThumbnail slug={t.slug} data={{ ...SAMPLE_RESUME, cv_language: sq ? "sq" : "en" }} />
                </span>
                <strong className="text-base">
                  {t.label}{" "}
                  <span className="text-sm font-medium text-muted-foreground">· {t.atsSafe ? "ATS" : t.photo ? L("foto", "photo") : ""}</span>
                </strong>
              </Link>
            ))}
          </div>
        </section>

        {/* SEO copy */}
        <section className="border-t border-border">
          <div className="mx-auto flex max-w-[1240px] flex-wrap gap-12 px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-[88px]">
            <h2 className="reveal m-0 flex-[1_1_300px] font-display text-3xl tracking-[-1.2px] sm:text-[40px]">{L("Si të shkruani një CV që funksionon në Shqipëri", "How to write a CV that works in Albania")}</h2>
            <div className="reveal flex flex-[2_1_560px] flex-col gap-4 text-[17px] leading-[1.7] text-ink-soft">
              <p className="m-0">{L("Punëdhënësit në Shqipëri e lexojnë një CV për pak sekonda. Vendosni në krye një përmbledhje të shkurtër, pastaj përvojën më të fundit me rezultate konkrete: numra, klientë, projekte.", "Employers in Albania skim a CV in seconds. Put a short summary at the top, then your most recent experience with concrete results: numbers, clients, projects.")}</p>
              <p className="m-0">{L("Shumë kompani përdorin sisteme ATS për të filtruar aplikimet. Një model i thjeshtë, me tituj të qartë seksionesh, lexohet më mirë sesa një dizajn me shumë grafika.", "Many companies filter applications with ATS software. A simple layout with clear section headings reads better than a design full of graphics.")}</p>
              <p className="m-0">
                {L("Nëse aplikoni te kompani ndërkombëtare, përgatitni edhe një version në anglisht. Me krijuesin e jobs.al mund ta mbani CV-në në të dyja gjuhët, dhe pastaj të aplikoni për ", "If you apply to international companies, prepare an English version too. With the jobs.al builder you can keep your CV in both languages, then apply to ")}
                <Link to="/jobs" className="font-semibold text-brand-red">{L("punët e hapura", "open jobs")}</Link>
                {L(" te ", " at ")}
                <Link to="/companies" className="font-semibold text-brand-red">{L("kompanitë që punësojnë", "companies hiring")}</Link>
                {L(" në Shqipëri.", " in Albania.")}
              </p>
              <Link to={`/blog?category=${encodeURIComponent("Resume Tips")}`} className="font-semibold text-brand-red">{L("Më shumë këshilla për CV-në në blog →", "More CV tips on the blog →")}</Link>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="border-t border-border">
          <div className="mx-auto flex max-w-[1240px] flex-wrap gap-12 px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-[88px]">
            <h2 className="reveal m-0 flex-[1_1_300px] font-display text-3xl tracking-[-1.2px] sm:text-[40px]">{L("Pyetje", "Questions")}</h2>
            <div className="reveal flex-[2_1_560px]">
              {FAQS.map((f, i) => (
                <details key={i} open={i === 0} className="border-t border-border py-5 last:border-b">
                  <summary className="min-h-[28px] cursor-pointer text-lg font-semibold">{pick(f.q)}</summary>
                  <p className="m-0 mt-3 text-base leading-relaxed text-ink-soft">{pick(f.a)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-[1240px] px-4 pb-16 min-[640px]:px-6 lg:px-8 lg:pb-24">
          <div className="reveal flex flex-wrap items-center justify-between gap-8 rounded-[28px] bg-ink p-8 text-white sm:px-16 sm:py-14">
            <div className="flex max-w-[620px] flex-col gap-2.5">
              <h2 className="m-0 font-display text-3xl tracking-[-1.2px] sm:text-[40px]">{L("Krijojeni CV-në në pesë minuta.", "Build your CV in five minutes.")}</h2>
              <p className="m-0 text-[17px] text-[#C9CBD0]">{L("Pastaj aplikoni për punët e hapura në Shqipëri.", "Then apply for open jobs in Albania.")}</p>
            </div>
            <Link to="/resume-builder" onClick={() => trackCta("/resume-builder")} className="flex h-14 items-center rounded-xl bg-brand-red px-[30px] text-[17px] font-bold text-white hover:bg-brand-dark">
              {L("Krijo CV-në time", "Build my CV")}
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
