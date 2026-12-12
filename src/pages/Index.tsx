import { Button } from "@/components/ui/button";
import { Search, MapPin, Building2, Users, Briefcase, Banknote, Sparkles, ArrowRight, Image as ImageIcon, Clock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useNavigate, Link } from "@/lib/router";
import Navigation from "@/components/Navigation";
import { useState, useEffect, useMemo } from "react";
import BannerSlot from "@/components/BannerSlot";
import { supabase } from "@/integrations/supabase/client";
import { TopEmployers } from "@/components/TopEmployers";
import { Helmet } from "react-helmet";
import { ALBANIAN_CITIES, JOB_CATEGORIES } from "@/lib/i18n";
import { htmlToPlainText, cn } from "@/lib/utils";
import { KilimBackdrop, KilimGlow } from "@/components/brand/Kilim";
import TiranaSkyline from "@/components/brand/TiranaSkyline";

const POPULAR_TAGS = [
  { sq: "Në distancë", en: "Remote" },
  { sq: "Me anglisht", en: "English-speaking" },
  { sq: "Shitje", en: "Sales" },
  { sq: "Mikpritje", en: "Hospitality" },
  { sq: "Praktika", en: "Internships" },
];

function timeAgo(dateStr: string, L: (sq: string, en: string) => string) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000));
  if (days === 0) return L("sot", "today");
  if (days === 1) return L("1 ditë më parë", "1 day ago");
  return L(`${days} ditë më parë`, `${days} days ago`);
}

function salaryLabel(job: any) {
  if (!job.is_salary_visible || !job.salary_min) return null;
  const cur = job.salary_currency || "EUR";
  const sym = cur === "EUR" ? "€" : cur + " ";
  return job.salary_max && job.salary_max !== job.salary_min
    ? `${sym}${job.salary_min.toLocaleString()}–${job.salary_max.toLocaleString()}`
    : `${sym}${job.salary_min.toLocaleString()}`;
}

function initials(name?: string) {
  if (!name) return "J";
  return name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

const AVATAR_PALETTE = [
  { bg: "#EAF1FB", fg: "#1D4F91" },
  { bg: "#FCEDEE", fg: "#A8141F" },
  { bg: "#FFF3DF", fg: "#8A5300" },
  { bg: "#E9F6EE", fg: "#1F6B3E" },
  { bg: "#EEF0F3", fg: "#4A4F59" },
];
function avatarColor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

/** A compact job row, matching the mockup's list-card style used throughout the site. */
function JobRow({ job, onClick, showPostedDate }: { job: any; onClick: () => void; showPostedDate?: boolean }) {
  const { L } = useLanguage();
  const color = avatarColor(job.companies?.name || job.title);
  const salary = salaryLabel(job);
  return (
    <button
      onClick={onClick}
      className="jx-lift reveal flex w-full items-center gap-4 rounded-2xl border border-border bg-white p-4 text-left transition-colors hover:border-ink/20 sm:p-5"
    >
      <span
        aria-hidden="true"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-bold"
        style={{ background: color.bg, color: color.fg }}
      >
        {initials(job.companies?.name)}
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block truncate text-[17px]">{job.title}</strong>
        <span className="block truncate text-sm text-muted-foreground">
          {job.companies?.name} · {job.location}
          {job.job_type ? ` · ${job.job_type.replace(/_/g, " ")}` : ""}
        </span>
      </span>
      <span className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
        {salary && <span className="text-sm font-semibold">{salary}</span>}
        {showPostedDate && job.created_at && (
          <span className="text-xs text-muted-foreground">{timeAgo(job.created_at, L)}</span>
        )}
      </span>
    </button>
  );
}

const Index = () => {
  const { user, userRole } = useAuth();
  const { L, language } = useLanguage();
  const navigate = useNavigate();
  const [featuredJobs, setFeaturedJobs] = useState<any[]>([]);
  const [latestJobs, setLatestJobs] = useState<any[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [totalJobs, setTotalJobs] = useState<number | null>(null);
  const [totalCompanies, setTotalCompanies] = useState<number | null>(null);
  const [heroSearchTerm, setHeroSearchTerm] = useState("");
  const [heroLocation, setHeroLocation] = useState("");
  const [latestPosts, setLatestPosts] = useState<any[]>([]);

  const handleHeroSearch = () => {
    const params = new URLSearchParams();
    if (heroSearchTerm) params.set("q", heroSearchTerm);
    if (heroLocation) params.set("location", heroLocation);
    navigate(`/jobs${params.toString() ? "?" + params.toString() : ""}`);
  };

  useEffect(() => {
    (async () => {
      const [featuredRes, latestRes, countRes, catRes, companiesRes, postsRes] = await Promise.all([
        supabase.from("jobs_public").select("*").eq("is_active", true).eq("is_featured", true).order("created_at", { ascending: false }).limit(3),
        supabase.from("jobs_public").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(8),
        supabase.from("jobs_public").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("jobs_public").select("category").eq("is_active", true),
        supabase.from("companies_public").select("id", { count: "exact", head: true }),
        supabase.from("posts_public").select("id, title, slug, excerpt, featured_image, category, published_at").eq("is_published", true).order("published_at", { ascending: false }).limit(3),
      ]);

      const attachCompanies = async (jobs: any[]) => {
        const ids = Array.from(new Set(jobs.map((j) => j.company_id).filter(Boolean)));
        if (!ids.length) return jobs;
        const { data: companies } = await supabase.from("companies_public").select("id, name, logo_url, location").in("id", ids);
        const byId = new Map((companies || []).map((c: any) => [c.id, c]));
        return jobs.map((j) => ({ ...j, companies: byId.get(j.company_id) || null }));
      };

      if (featuredRes.data) setFeaturedJobs(await attachCompanies(featuredRes.data));
      if (latestRes.data) setLatestJobs(await attachCompanies(latestRes.data));
      if (typeof countRes.count === "number") setTotalJobs(countRes.count);
      if (typeof companiesRes.count === "number") setTotalCompanies(companiesRes.count);
      if (postsRes.data) setLatestPosts(postsRes.data);
      if (catRes.data) {
        const counts: Record<string, number> = {};
        catRes.data.forEach((row: any) => {
          if (row.category) counts[row.category] = (counts[row.category] || 0) + 1;
        });
        setCategoryCounts(counts);
      }
    })();
  }, []);

  // Employers type their own category as free text, so it rarely matches JOB_CATEGORIES
  // exactly. Rank the real category values from live jobs and borrow an icon/translation
  // from JOB_CATEGORIES by a loose match, falling back to a generic briefcase icon.
  const topCategories = useMemo(() => {
    return Object.entries(categoryCounts)
      .filter(([name]) => name)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name, count]) => {
        const match = JOB_CATEGORIES.find(
          (c) => c.en.toLowerCase() === name.toLowerCase() || name.toLowerCase().includes(c.en.toLowerCase())
        );
        return { name, count, icon: match?.icon || "💼", sq: match?.sq || name };
      });
  }, [categoryCounts]);

  const sideJobs = featuredJobs.length ? featuredJobs : latestJobs.slice(0, 3);

  return (
    <>
      <Helmet>
        <title>Jobs.al: Jobs in Albania | Job Openings & Career Portal</title>
        <meta name="description" content="Albania's #1 job portal. Browse job openings & opportunities in Tirana, Durres & all cities. Find full-time job vacancies, apply online & build your CV. Jobs for foreigners & English speakers welcome." />
        <meta name="keywords" content="jobs in albania, jobs in tirana, albania jobs, job vacancies, pune shqiperi, pune ne tirane, albania job portal, jobs hiring near me, job search, al jobs, jobs al, work albania, where to find jobs, job in albania, job openings in albania, job opportunities in albania, albania jobs for foreigners, english speaking jobs in albania, hiring in albania, vacancies albania, job offers albania, jobs for expats albania, jobs in durres, jobs for americans in albania" />
        <link rel="canonical" href="https://jobs.al" />
        <meta property="og:title" content="Jobs.al: Jobs in Albania | Job Openings & Career Portal" />
        <meta property="og:description" content="Albania's #1 job portal. Browse job openings & vacancies in Tirana, Durres & all Albanian cities. Jobs for foreigners welcome. Free AI resume builder included." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://jobs.al" />
        <meta property="og:image" content="https://jobs.al/og-image.jpg" />
        <meta property="og:site_name" content="Jobs.al" />
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "Jobs.al",
            url: "https://jobs.al",
            potentialAction: {
              "@type": "SearchAction",
              target: "https://jobs.al/jobs?q={search_term_string}",
              "query-input": "required name=search_term_string",
            },
          })}
        </script>
      </Helmet>

      <div className="min-h-screen overflow-x-clip bg-background">
        <Navigation />

        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border bg-paper">
          <KilimBackdrop />
          <KilimGlow style={{ right: "8%", top: "14%" }} delay={0} />
          <KilimGlow style={{ right: "31%", top: "9%" }} delay={1.6} />
          <KilimGlow style={{ right: "4%", top: "62%" }} delay={3.1} />
          <KilimGlow style={{ right: "37%", top: "70%" }} delay={2.2} />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[120px] sm:block">
            <TiranaSkyline height={120} seed={21} />
          </div>

          <div className="relative mx-auto flex max-w-[1240px] flex-wrap items-center gap-10 px-4 pb-[110px] pt-12 min-[640px]:px-6 sm:pb-[150px] sm:pt-[88px] lg:px-8">
            <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
              <h1
                className={`m-0 font-display text-[36px] font-bold leading-[1.05] tracking-[-1.2px] sm:tracking-[-2px] lg:tracking-[-2.4px] ${
                  language === "sq" ? "sm:text-[48px] lg:text-[56px]" : "sm:text-[56px] lg:text-[68px]"
                }`}
              >
                {L("Gjej punë në Shqipëri", "Find jobs in Albania")}
                <br />
                {L("që i përshtaten jetës tënde.", "that fit your life.")}
              </h1>
              <p className={`m-0 text-lg leading-relaxed text-ink-soft sm:text-[19px] ${language === "sq" ? "max-w-[620px]" : "max-w-[560px]"}`}>
                {L(
                  "Punë të vërteta nga punëdhënës shqiptarë dhe ndërkombëtarë në Tiranë, Durrës dhe në distancë. Apliko me një CV falas në shqip ose anglisht.",
                  "Real jobs from Albanian and international employers in Tirana, Durrës and remote. Apply with a free CV in Albanian or English."
                )}
              </p>

              <form
                role="search"
                onSubmit={(e) => { e.preventDefault(); handleHeroSearch(); }}
                className="flex max-w-[640px] flex-wrap gap-2 rounded-2xl border border-border bg-white p-2 shadow-[0_12px_32px_rgba(22,24,29,.06)]"
              >
                <label className="flex h-[52px] flex-[2_1_220px] items-center gap-2.5 px-3">
                  <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <span className="sr-only">{L("Pozicioni ose fjala kyçe", "Job title or keyword")}</span>
                  <input
                    value={heroSearchTerm}
                    onChange={(e) => setHeroSearchTerm(e.target.value)}
                    placeholder={L("Pozicioni ose fjala kyçe", "Job title or keyword")}
                    className="w-full border-0 bg-transparent text-base outline-none"
                  />
                </label>
                <label className="flex h-[52px] flex-[1_1_190px] items-center gap-2.5 border-l border-border px-3">
                  <MapPin className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <span className="sr-only">{L("Qyteti", "City")}</span>
                  <select
                    value={heroLocation}
                    onChange={(e) => setHeroLocation(e.target.value)}
                    className="w-full border-0 bg-transparent text-base outline-none"
                  >
                    <option value="">{L("Gjithë Shqipëria", "All of Albania")}</option>
                    {ALBANIAN_CITIES.map((c) => (
                      <option key={c.key} value={c.en}>{L(c.sq, c.en)}</option>
                    ))}
                  </select>
                </label>
                <Button type="submit" className="h-[52px] shrink-0 rounded-[10px] bg-brand-red px-7 text-base font-semibold hover:bg-brand-dark">
                  {L("Kërko punë", "Search jobs")}
                </Button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>{L("Të kërkuara:", "Popular:")}</span>
                {POPULAR_TAGS.map((tag) => (
                  <button
                    key={tag.en}
                    onClick={() => navigate(`/jobs?q=${encodeURIComponent(tag.en)}`)}
                    className="rounded-full border border-border bg-white px-3 py-1.5 text-ink transition-colors hover:border-ink/30"
                  >
                    {L(tag.sq, tag.en)}
                  </button>
                ))}
              </div>
            </div>

            {sideJobs.length > 0 && (
              <div aria-label={L("Punët më të reja", "Newest jobs")} className="flex min-w-0 flex-1 basis-[380px] flex-col gap-3">
                {sideJobs.map((job, i) => {
                  const color = avatarColor(job.companies?.name || job.title);
                  const salary = salaryLabel(job);
                  return (
                    <button
                      key={job.id}
                      onClick={() => navigate(`/jobs/${job.slug}`)}
                      className={cn(
                        "jx-lift flex items-center gap-3.5 rounded-2xl border border-border bg-white p-4 text-left transition-colors hover:border-ink/20",
                        i === 1 && "sm:ml-7"
                      )}
                    >
                      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-bold" style={{ background: color.bg, color: color.fg }}>
                        {initials(job.companies?.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-base">{job.title}</strong>
                        <span className="block truncate text-sm text-muted-foreground">{job.companies?.name} · {job.location}</span>
                      </span>
                      {salary && (
                        <span className="shrink-0 whitespace-nowrap rounded-lg bg-[#E9F6EE] px-2.5 py-1 text-sm font-semibold text-[#1F6B3E]">{salary}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <div className="mx-auto max-w-[1240px] px-4 pt-10 min-[640px]:px-6 lg:px-8">
          <BannerSlot placement="home_top" className="mx-auto" />
        </div>

        {/* Latest jobs */}
        <section className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-20">
          <div className="reveal mb-8 flex flex-wrap items-end justify-between gap-6">
            <div>
              <h2 className="m-0 mb-2 font-display text-3xl tracking-[-1.2px] sm:text-4xl">{L("Punët më të reja", "Latest jobs")}</h2>
              <p className="m-0 text-lg text-ink-soft">{L("Publikuar në 14 ditët e fundit, më të rejat në krye.", "Posted in the last 14 days, newest first.")}</p>
            </div>
            <Link to="/jobs" className="font-semibold hover:text-brand-red">
              {L("Shiko të gjitha punët →", "See all jobs →")}
            </Link>
          </div>

          {latestJobs.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">{L("Nuk ka punë aktualisht. Kthehuni së shpejti!", "No jobs posted yet. Check back soon!")}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {latestJobs.map((job) => (
                <JobRow key={job.id} job={job} showPostedDate onClick={() => navigate(`/jobs/${job.slug}`)} />
              ))}
            </div>
          )}
        </section>

        {/* Browse by field */}
        <section className="border-y border-border bg-paper">
          <div className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-20">
            <h2 className="reveal m-0 mb-8 font-display text-3xl tracking-[-1.2px] sm:text-4xl">{L("Shfleto sipas fushës", "Browse by field")}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {topCategories.map((cat) => (
                <button
                  key={cat.name}
                  onClick={() => navigate(`/jobs?category=${encodeURIComponent(cat.name)}`)}
                  className="jx-lift reveal flex flex-col gap-4 rounded-2xl border border-border bg-white p-5 text-left"
                >
                  <span className="text-2xl" aria-hidden="true">{cat.icon}</span>
                  <span>
                    <strong className="block text-[17px]">{L(cat.sq, cat.name)}</strong>
                    <span className="text-sm text-muted-foreground">{L("Shiko punët →", "See jobs →")}</span>
                  </span>
                </button>
              ))}
              <Link to="/jobs" className="jx-lift reveal flex flex-col gap-4 rounded-2xl border border-ink bg-ink p-5 text-white">
                <ArrowRight className="h-6 w-6" />
                <span>
                  <strong className="block text-[17px]">{L("Të gjitha fushat", "All fields")}</strong>
                  <span className="text-sm text-white/70">{L("Shfleto gjithçka", "Browse everything")}</span>
                </span>
              </Link>
            </div>
          </div>
        </section>

        {/* Featured jobs (paid placements) */}
        {featuredJobs.length > 0 && (
          <section className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-20">
            <div className="reveal mb-8 flex flex-wrap items-end justify-between gap-6">
              <div>
                <h2 className="m-0 mb-2 font-display text-3xl tracking-[-1.2px] sm:text-4xl">{L("Punë të zgjedhura", "Featured jobs")}</h2>
                <p className="m-0 text-lg text-ink-soft">{L("Të zgjedhura nga punëdhënës kryesues në Shqipëri.", "Hand-picked jobs from top employers in Albania.")}</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {featuredJobs.map((job) => (
                <JobRow key={job.id} job={job} onClick={() => navigate(`/jobs/${job.slug}`)} />
              ))}
            </div>
          </section>
        )}

        {/* CV builder promo */}
        <section className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-12 px-4 py-20 min-[640px]:px-6 lg:px-8 lg:py-24">
          <div className="reveal flex flex-1 basis-[440px] flex-col gap-5">
            <span className="text-[13px] font-bold uppercase tracking-[1.2px] text-brand-red">{L("Krijues CV falas", "Free CV builder")}</span>
            <h2 className="m-0 font-display text-3xl leading-tight tracking-[-1.2px] sm:text-[44px]">
              {L("Një CV që punëdhënësit e lexojnë deri në fund.", "A CV employers read to the end.")}
            </h2>
            <p className="m-0 text-lg leading-relaxed text-ink-soft">
              {L(
                "Zgjidh një nga katër dizajnet, shkruaje në shqip ose anglisht dhe shkarko një PDF të pastër. Ke tashmë CV? Importoje dhe ne plotësojmë seksionet për ty.",
                "Pick one of four designs, write it in Albanian or English, and download a clean PDF. Already have a CV? Import it and we fill in the sections for you."
              )}
            </p>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-base">
              {[
                L("Dizajnet Dajti, Vlora, Valbona dhe Ksamil", "Dajti, Vlora, Valbona and Ksamil designs"),
                L("Importo nga PDF ose Word", "Import from PDF or Word"),
                L("Apliko për çdo punë në jobs.al me një klikim", "Apply to any job on jobs.al in one click"),
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1F8A4C" strokeWidth="2.4"><path d="m5 12 4 4 10-10" /></svg>
                  {line}
                </li>
              ))}
            </ul>
            <Button asChild className="h-[52px] self-start rounded-[10px] bg-brand-red px-6 text-base font-semibold hover:bg-brand-dark">
              <Link to="/resume-builder">{L("Krijo CV-në time", "Build my CV")}</Link>
            </Button>
          </div>
          <div className="reveal relative hidden h-[360px] flex-1 basis-[440px] overflow-hidden rounded-[24px] bg-paper sm:block lg:h-[440px]">
            <div className="absolute left-[8%] top-[11%] flex w-[55%] max-w-[280px] -rotate-6 flex-col gap-2.5 rounded-lg bg-white p-6 shadow-[0_20px_44px_rgba(22,24,29,.12)]">
              <div className="h-3.5 w-3/5 rounded bg-ink" />
              <div className="h-2 w-2/5 rounded bg-brand-red" />
              <div className="my-2 h-px bg-border" />
              <div className="h-1.5 rounded bg-border" />
              <div className="h-1.5 w-[86%] rounded bg-border" />
              <div className="h-1.5 w-[92%] rounded bg-border" />
              <div className="mt-3 h-2 w-[34%] rounded bg-ink-soft" />
              <div className="h-1.5 rounded bg-border" />
              <div className="h-1.5 w-[78%] rounded bg-border" />
            </div>
            <div className="absolute right-[8%] top-[22%] flex w-[48%] max-w-[260px] rotate-6 flex-col gap-2.5 rounded-lg bg-ink p-6 shadow-[0_20px_44px_rgba(22,24,29,.18)]">
              <div className="h-14 w-14 rounded-full bg-brand-red" />
              <div className="h-3 w-[70%] rounded bg-white" />
              <div className="h-1.5 w-[90%] rounded bg-white/20" />
              <div className="h-1.5 w-[76%] rounded bg-white/20" />
              <div className="h-1.5 w-[84%] rounded bg-white/20" />
            </div>
          </div>
        </section>

        {/* Employer CTA */}
        <section className="mx-auto max-w-[1240px] px-4 pb-20 min-[640px]:px-6 lg:px-8">
          <div className="reveal flex flex-wrap items-center gap-10 rounded-[28px] bg-ink p-8 text-white sm:p-16">
            <div className="flex flex-[2_1_420px] flex-col gap-4">
              <span className="text-[13px] font-bold uppercase tracking-[1.2px] text-[#FF8A8F]">{L("Për punëdhënësit", "For employers")}</span>
              <h2 className="m-0 font-display text-3xl leading-tight tracking-[-1.2px] sm:text-[44px]">
                {L("Njoftimi i parë çdo muaj është falas.", "Your first listing each month is free.")}
              </h2>
              <p className="m-0 text-lg leading-relaxed text-white/80">
                {L(
                  "Publikoni një punë në pesë minuta dhe shihni çdo kandidat në një vend. Njoftime të tjera nga €25, ose 5 në muaj për €79.",
                  "Post a job in five minutes and see every applicant in one place. More listings from €25, or 5 a month for €79."
                )}
              </p>
            </div>
            <div className="flex flex-1 basis-[260px] flex-col gap-3">
              <Button asChild className="h-14 rounded-xl bg-brand-red text-base font-semibold hover:bg-brand-dark">
                <Link to={user ? (userRole === "employer" || userRole === "admin" ? "/dashboard" : "/jobs") : "/auth?type=employer"}>
                  {L("Publiko punë falas", "Post a job free")}
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-14 rounded-xl border-[#3A3D45] bg-transparent text-base font-semibold text-white hover:bg-white/10 hover:text-white">
                <Link to="/pricing">{L("Shiko çmimet", "See pricing")}</Link>
              </Button>
            </div>
          </div>
        </section>

        {/* Top Employers (revenue placements) */}
        <TopEmployers />

        {/* Career advice / blog */}
        {latestPosts.length > 0 && (
          <section className="border-t border-border">
            <div className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8 lg:py-20">
              <div className="reveal mb-8 flex flex-wrap items-end justify-between gap-6">
                <h2 className="m-0 font-display text-3xl tracking-[-1.2px] sm:text-4xl">{L("Këshilla karriere", "Career advice")}</h2>
                <Link to="/blog" className="font-semibold hover:text-brand-red">{L("Të gjithë artikujt →", "All articles →")}</Link>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {latestPosts.map((post, i) => {
                  const bg = [["#EAF1FB"], ["#FCEDEE"], ["#FFF3DF"]][i % 3][0];
                  const date = post.published_at
                    ? new Date(post.published_at).toLocaleDateString(L("sq-AL", "en-GB"), { day: "numeric", month: "short", year: "numeric" })
                    : null;
                  return (
                    <Link key={post.id} to={`/blog/${post.slug}`} className="jx-lift reveal flex flex-col gap-3.5 rounded-2xl">
                      <span aria-hidden="true" className="block h-[200px] overflow-hidden rounded-2xl" style={{ background: bg }}>
                        {post.featured_image ? (
                          <img src={post.featured_image} alt="" className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center"><ImageIcon className="h-8 w-8 opacity-30" /></span>
                        )}
                      </span>
                      <span className="text-[13px] text-muted-foreground">{post.category || L("Këshilla karriere", "Career advice")}{date ? ` · ${date}` : ""}</span>
                      <strong className="font-display text-xl leading-snug">{post.title}</strong>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>
    </>
  );
};

export default Index;
