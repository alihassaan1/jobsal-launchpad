import BannerSlot from "@/components/BannerSlot";
import { htmlToPlainText, cn } from "@/lib/utils";
import { useState, Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Search, Bookmark, Facebook } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Link, useNavigate } from "@/lib/router";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSocialLinks } from "@/hooks/useSocialLinks";
import { Helmet } from "react-helmet";
import { JOB_CATEGORIES, ALBANIAN_CITIES } from "@/lib/i18n";
import Navigation from "@/components/Navigation";

const JOB_TYPES = [
  { value: "full_time", sq: "Me kohë të plotë", en: "Full-time" },
  { value: "part_time", sq: "Me kohë të pjesshme", en: "Part-time" },
  { value: "contract", sq: "Kontratë", en: "Contract" },
  { value: "internship", sq: "Praktikë", en: "Internship" },
  { value: "freelance", sq: "Freelance", en: "Freelance" },
];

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
function initials(name?: string) {
  if (!name) return "J";
  return name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}
function timeAgo(dateStr: string, L: (sq: string, en: string) => string) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000));
  if (days === 0) return L("sot", "today");
  if (days === 1) return L("1 ditë më parë", "1 day ago");
  return L(`${days} ditë më parë`, `${days} days ago`);
}

const Jobs = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language, t, L } = useLanguage();
  const { social_facebook: fbUrl } = useSocialLinks();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchTerm, setSearchTerm] = useState(searchParams.get("q") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "all");
  const [location, setLocation] = useState(searchParams.get("location") || "all");
  const [jobTypes, setJobTypes] = useState<string[]>([]);
  const [salaryOnly, setSalaryOnly] = useState(false);
  const [sort, setSort] = useState<"newest" | "salary">("newest");
  const page = Math.max(0, (Number(searchParams.get("page")) || 1) - 1);
  const pageSearch = (i: number) => {
    const next = new URLSearchParams(searchParams);
    if (i > 0) next.set("page", String(i + 1)); else next.delete("page");
    return next.toString() ? `?${next}` : "";
  };
  const setPage = (i: number) => { if (i !== page) setSearchParams(new URLSearchParams(pageSearch(i)), { replace: true }); };
  const PAGE_SIZE = 10;

  const { data: jobs, isLoading } = useQuery({
    queryKey: ["jobs", searchTerm, category, location, jobTypes, salaryOnly, sort],
    queryFn: async () => {
      let query = supabase
        .from("jobs_public")
        .select(`*, companies:companies_public(name, logo_url, location)`)
        .eq("is_active", true);

      if (searchTerm) query = query.ilike("title", `%${searchTerm}%`);
      if (category !== "all") query = query.eq("category", category);
      if (location !== "all") query = query.ilike("location", `%${location}%`);
      if (jobTypes.length === 1) query = query.eq("job_type", jobTypes[0] as any);
      else if (jobTypes.length > 1) query = query.in("job_type", jobTypes as any);
      if (salaryOnly) query = query.eq("is_salary_visible", true).not("salary_min", "is", null);

      query = sort === "salary"
        ? query.order("salary_min", { ascending: false, nullsFirst: false })
        : query.order("created_at", { ascending: false });

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const toggleJobType = (value: string) =>
    setJobTypes((cur) => (cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]));

  const clearAll = () => {
    setSearchTerm(""); setCategory("all"); setLocation("all"); setJobTypes([]); setSalaryOnly(false); setSort("newest"); setPage(0);
  };

  const activeFilterCount = [category !== "all", location !== "all", jobTypes.length > 0, salaryOnly].filter(Boolean).length;

  const formatSalary = (job: any) => {
    if (!job.is_salary_visible || !job.salary_min) return null;
    const cur = "€"; // salaries are shown in euros only
    return job.salary_max && job.salary_max !== job.salary_min
      ? `${cur}${job.salary_min.toLocaleString()}–${job.salary_max.toLocaleString()} ${L("/ muaj", "/ month")}`
      : `${cur}${job.salary_min.toLocaleString()} ${L("/ muaj", "/ month")}`;
  };

  const jobTypeLabel = (value: string) => {
    const match = JOB_TYPES.find((j) => j.value === value);
    return match ? L(match.sq, match.en) : value?.replace(/_/g, " ");
  };

  const total = jobs?.length || 0;
  const pageJobs = jobs?.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE) || [];
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <Helmet>
        <title>{language === "sq" ? "Pune në Shqipëri | Vende Pune në Tiranë & Të Gjitha Qytetet | Jobs.al" : "Job Openings in Albania | Find Jobs in Tirana & All Cities | Jobs.al"}</title>
        <meta
          name="description"
          content={
            language === "sq"
              ? "Kërko vende pune në Shqipëri. Gjej pozicione me kohë të plotë, të pjesshme dhe në distancë në Tiranë, Durrës dhe qytete të tjera. Apliko online tani."
              : "Search job openings & vacancies in Albania. Find full-time, part-time & remote job opportunities in Tirana, Durres & all cities. Hiring now, apply online today."
          }
        />
        <meta name="keywords" content="job vacancies, jobs in albania, jobs in tirana, full time jobs, jobs hiring near me, albania jobs, pune shqiperi, job openings, job opportunities, vacancies albania, albania job apply, hiring in albania, job offers albania, english speaking jobs albania" />
        <meta property="og:title" content={language === "sq" ? "Vende Pune në Shqipëri | Jobs.al" : "Job Openings in Albania | Jobs.al"} />
        <meta property="og:description" content="Browse and apply to hundreds of job openings & vacancies across Albania. Full-time, part-time & remote opportunities." />
        <meta property="og:url" content="https://jobs.al/jobs" />
        <meta property="og:image" content="https://jobs.al/og-image.jpg" />
      </Helmet>

      <div className="flex min-h-screen flex-col bg-background">
        <Navigation />

        <section className="border-b border-border bg-paper">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-5 px-4 py-10 min-[640px]:px-6 lg:px-8">
            <h1 className="m-0 font-display text-3xl tracking-[-1.2px] sm:text-4xl">{L("Punë në Shqipëri", "Jobs in Albania")}</h1>
            <form
              role="search"
              onSubmit={(e) => { e.preventDefault(); setPage(0); }}
              className="flex flex-wrap gap-2 rounded-2xl border border-border bg-white p-2"
            >
              <label className="flex h-12 flex-[2_1_260px] items-center gap-2.5 px-3">
                <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
                <span className="sr-only">{L("Fjala kyçe", "Keyword")}</span>
                <input
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(0); }}
                  placeholder={t("jobs.searchPlaceholder")}
                  className="w-full border-0 bg-transparent text-base outline-none"
                />
              </label>
              <label className="flex h-12 flex-[1_1_180px] items-center gap-2.5 border-l border-border px-3">
                <span className="sr-only">{L("Qyteti", "City")}</span>
                <select
                  value={location}
                  onChange={(e) => { setLocation(e.target.value); setPage(0); }}
                  className="w-full border-0 bg-transparent text-base outline-none"
                >
                  <option value="all">{t("jobs.allLocations")}</option>
                  {ALBANIAN_CITIES.map((c) => (
                    <option key={c.key} value={c.en}>{L(c.sq, c.en)}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className="h-12 rounded-[10px] bg-brand-red px-7 font-semibold text-white hover:bg-brand-dark">
                {L("Kërko", "Search")}
              </button>
            </form>
          </div>
        </section>

        <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-wrap items-start gap-10 px-4 py-8 min-[640px]:px-6 lg:px-8">
          {/* Filters sidebar */}
          <aside aria-label={t("jobs.allCategories")} className="flex max-w-[280px] flex-1 basis-[240px] flex-col gap-7">
            <div className="flex items-center justify-between">
              <strong className="text-[17px]">{L("Filtrat", "Filters")}</strong>
              {activeFilterCount > 0 && (
                <button onClick={clearAll} className="text-sm font-semibold text-brand-red">
                  {L("Pastro të gjitha", "Clear all")}
                </button>
              )}
            </div>

            <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
              <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{L("Fusha", "Category")}</legend>
              <select
                value={category}
                onChange={(e) => { setCategory(e.target.value); setPage(0); }}
                className="h-11 rounded-lg border border-border bg-white px-2.5 text-sm"
              >
                <option value="all">{t("jobs.allCategories")}</option>
                {JOB_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.en}>{c.icon} {L(c.sq, c.en)}</option>
                ))}
              </select>
            </fieldset>

            <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
              <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{L("Lloji i punës", "Job type")}</legend>
              {JOB_TYPES.map((jt) => (
                <label key={jt.value} className="flex min-h-[32px] items-center gap-2.5 text-[15px]">
                  <input type="checkbox" checked={jobTypes.includes(jt.value)} onChange={() => { toggleJobType(jt.value); setPage(0); }} className="h-[18px] w-[18px] accent-brand-red" />
                  {L(jt.sq, jt.en)}
                </label>
              ))}
            </fieldset>

            <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
              <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{L("Paga", "Salary")}</legend>
              <label className="flex min-h-[32px] items-center gap-2.5 text-[15px]">
                <input type="checkbox" checked={salaryOnly} onChange={(e) => { setSalaryOnly(e.target.checked); setPage(0); }} className="h-[18px] w-[18px] accent-brand-red" />
                {L("Vetëm punët që shfaqin pagën", "Only jobs that show salary")}
              </label>
            </fieldset>

            <div className="flex flex-col gap-2.5 rounded-2xl bg-brand-tint p-5">
              <strong className="text-[15px]">{L("Merrni këto punë me email", "Get these jobs by email")}</strong>
              <span className="text-sm leading-relaxed text-ink-soft">{L("Punë të reja çdo javë, falas.", "New jobs every week, free.")}</span>
              <a
                href="#job-alert"
                className="flex h-11 items-center justify-center rounded-[10px] bg-brand-red text-center font-semibold text-white"
              >
                {L("Krijo njoftim pune", "Create job alert")}
              </a>
            </div>

            {fbUrl && (
            <div data-fb-placement="jobs_sidebar" className="relative flex flex-col gap-3.5 overflow-hidden rounded-[20px] border border-border bg-white p-5">
              <span aria-hidden="true" className="absolute -bottom-16 -right-11 h-[130px] w-[130px] rounded-full bg-[#EAF2FE]" />
              <div className="relative flex items-center gap-3">
                <Facebook className="h-10 w-10 shrink-0 rounded-full bg-[#1877F2] p-2 text-white" />
                <span>
                  <strong className="block text-base">{L("Ndiqni jobs.al në Facebook", "Follow jobs.al on Facebook")}</strong>
                  <span className="text-[13px] text-ink-soft"><strong className="text-ink">4,000</strong> {L("persona e ndjekin tashmë", "people already follow")}</span>
                </span>
              </div>
              <a href={fbUrl} target="_blank" rel="noreferrer" className="relative flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[#1877F2] font-semibold text-white">
                {L("Ndiqni në Facebook", "Follow on Facebook")}
              </a>
            </div>
            )}
          </aside>

          {/* Results */}
          <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[15px] text-ink-soft">
                <strong className="text-ink">{total}</strong> {t("jobs.found").toLowerCase()}
              </span>
              <label className="flex items-center gap-2 text-sm text-ink-soft">
                {L("Rendit", "Sort")}
                <select value={sort} onChange={(e) => setSort(e.target.value as "newest" | "salary")} className="h-[34px] rounded-lg border border-border bg-white px-2 text-ink">
                  <option value="newest">{L("Më të rejat", "Newest")}</option>
                  <option value="salary">{L("Paga më e lartë", "Highest salary")}</option>
                </select>
              </label>
            </div>

            {isLoading ? (
              <div className="flex flex-col gap-3">
                {[1, 2, 3].map((i) => <div key={i} className="h-[140px] animate-pulse rounded-2xl bg-muted" />)}
              </div>
            ) : pageJobs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-12 text-center text-lg text-muted-foreground">{t("jobs.noJobs")}</div>
            ) : (
              (jobs || []).map((job: any, index: number) => {
                const color = avatarColor(job.companies?.name || job.title);
                const salary = formatSalary(job);
                return (
                  <Fragment key={job.id}>
                    {index === page * PAGE_SIZE + 5 && <div className="my-1"><BannerSlot placement="jobs_list" /></div>}
                    <Link
                      to={`/jobs/${job.slug}`}
                      className={cn(
                        "reveal jx-lift flex gap-4 rounded-2xl border border-border p-6 text-left",
                        job.is_featured ? "bg-[#FFFDF7]" : "bg-white",
                        (index < page * PAGE_SIZE || index >= (page + 1) * PAGE_SIZE) && "hidden"
                      )}
                    >
                      <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-bold" style={{ background: color.bg, color: color.fg }}>
                        <span translate="no">{initials(job.companies?.name)}</span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2.5">
                          {job.is_featured && (
                            <span className="rounded-md bg-[#FFF3DF] px-2 py-0.5 text-xs font-bold text-[#8A5300]">{t("jobs.featured").toUpperCase()}</span>
                          )}
                          <span className="text-[13px] text-muted-foreground">{job.companies?.name}</span>
                        </div>
                        <h2 className="m-0 text-xl tracking-[-0.4px]">{job.title}</h2>
                        <p className="mb-0 mt-1 line-clamp-2 text-[15px] leading-relaxed text-ink-soft">{htmlToPlainText(job.description)}</p>
                        <div className="mt-2 flex flex-wrap gap-2 text-[13px] text-ink-soft">
                          <span className="rounded-lg bg-muted px-2.5 py-1">{job.location}{job.is_remote ? ` · ${t("jobs.remote")}` : ""}</span>
                          <span className="rounded-lg bg-muted px-2.5 py-1">{jobTypeLabel(job.job_type)}</span>
                          {salary && <span className="whitespace-nowrap rounded-lg bg-[#E9F6EE] px-2.5 py-1 font-semibold text-[#1F6B3E]">{salary}</span>}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end justify-between gap-3">
                        <Bookmark className="h-[18px] w-[18px] text-ink" />
                        <span className="whitespace-nowrap text-[13px] text-muted-foreground">{job.created_at ? timeAgo(job.created_at, L) : ""}</span>
                      </div>
                    </Link>
                  </Fragment>
                );
              })
            )}
            {pageJobs.length > 0 && pageJobs.length <= 5 && <BannerSlot placement="jobs_list" />}

            {pageCount > 1 && (
              <nav aria-label={L("Faqet", "Pages")} className="mt-4 flex justify-center gap-2">
                {Array.from({ length: pageCount }).map((_, i) => (
                  <Link
                    key={i}
                    to={{ pathname: "/jobs", search: pageSearch(i) }}
                    aria-current={page === i ? "page" : undefined}
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-[10px] font-semibold",
                      page === i ? "bg-ink text-white" : "border border-border text-ink"
                    )}
                  >
                    {i + 1}
                  </Link>
                ))}
                {page < pageCount - 1 && (
                  <Link to={{ pathname: "/jobs", search: pageSearch(page + 1) }} className="flex h-11 items-center rounded-[10px] border border-border px-4 text-ink">
                    {L("Tjetra →", "Next →")}
                  </Link>
                )}
              </nav>
            )}
          </main>
        </div>
      </div>
    </>
  );
};

export default Jobs;
