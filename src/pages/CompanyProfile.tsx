import { companySeo, defaultCompanyDescription } from "@/lib/companySeo";
import { hasCompanyContent } from "@/lib/seoSlugs";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Link, useNavigate, Navigate } from "@/lib/router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { trackPageView } from "@/lib/pageView";
import { Helmet } from "react-helmet";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import Navigation from "@/components/Navigation";
import { CheckCircle, Heart, Linkedin, Facebook, Instagram, Star } from "lucide-react";
import { cn } from "@/lib/utils";

const PALETTE = [
  { bg: "#EAF1FB", fg: "#1D4F91" },
  { bg: "#FCEDEE", fg: "#A8141F" },
  { bg: "#FFF3DF", fg: "#8A5300" },
  { bg: "#E9F6EE", fg: "#1F6B3E" },
  { bg: "#EEF0F3", fg: "#4A4F59" },
  { bg: "#E6F4F7", fg: "#145E6E" },
  { bg: "#F3ECFA", fg: "#5B2E8A" },
];
const colorFor = (seed: string) => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};
const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

// Branded-page JSON fields are free-form; read them defensively.
function galleryUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((g) => (typeof g === "string" ? g : g && typeof g === "object" ? (g as any).url || (g as any).src : null))
    .filter((u): u is string => typeof u === "string" && /^https?:\/\//.test(u))
    .slice(0, 3);
}
function firstTestimonial(raw: unknown): { quote: string; name?: string; role?: string } | null {
  if (!Array.isArray(raw)) return null;
  const t = raw.find((x) => x && typeof x === "object" && typeof (x as any).quote === "string");
  return t ? { quote: (t as any).quote, name: (t as any).name, role: (t as any).role } : null;
}
function benefitList(summary?: string | null): string[] {
  if (!summary) return [];
  return summary.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
}

const CompanyProfile = () => {
  const { slug } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const { L, language } = useLanguage();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isFollowing, setIsFollowing] = useState(false);

  const { data: storedCompany, isLoading } = useQuery({
    queryKey: ["company", slug],
    queryFn: async () => {
      const { data, error } = await supabase.from("companies_public").select("*").eq("slug", slug).maybeSingle();
      if (error) throw error;
      if (data) return data;
      // The URL may be a company's earlier address.
      const { data: moved } = await (supabase as any).from("company_slug_redirects").select("company_id").eq("old_slug", slug).maybeSingle();
      if (!moved) return null;
      const { data: current, error: currentError } = await supabase.from("companies_public").select("*").eq("id", moved.company_id).maybeSingle();
      if (currentError) throw currentError;
      return current;
    },
    enabled: !!slug,
  });

  // The untouched starter text is stored in Albanian; show it in the reader's language.
  const company = storedCompany && storedCompany.description === defaultCompanyDescription(storedCompany.name, "sq")
    ? { ...storedCompany, description: defaultCompanyDescription(storedCompany.name, language) }
    : storedCompany;

  useEffect(() => {
    if (company?.id) void trackPageView("company", company.id);
  }, [company?.id]);

  const { data: companyJobs } = useQuery({
    queryKey: ["company-jobs", company?.id],
    queryFn: async () => {
      if (!company?.id) return [];
      const { data, error } = await supabase
        .from("jobs_public")
        .select("*")
        .eq("company_id", company.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!company?.id,
  });

  const { data: sponsoredPosts } = useQuery({
    queryKey: ["sponsored-posts", company?.id],
    queryFn: async () => {
      if (!company?.id) return [];
      const { data, error } = await supabase
        .from("posts_public")
        .select("*")
        .eq("company_id", company.id)
        .eq("is_sponsored", true)
        .eq("is_published", true)
        .order("published_at", { ascending: false })
        .limit(3);
      if (error) throw error;
      return data;
    },
    enabled: !!company?.id,
  });

  const branded = !!company?.branded_page_enabled;

  // Similar companies (hidden on branded pages, as in the design)
  const { data: similar } = useQuery({
    queryKey: ["similar-companies", company?.id, company?.industry],
    enabled: !!company?.id && !!company?.industry && !branded,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies_public")
        .select("id, name, slug, industry, jobs(count)")
        .eq("jobs.is_active", true)
        .eq("industry", company!.industry)
        .eq("is_verified", true)
        .neq("id", company!.id)
        .not("name", "ilike", "%(Draft)%")
        .limit(12);
      if (error) throw error;
      return (data || [])
        .map((c: any) => ({ ...c, open: c.jobs?.[0]?.count || 0 }))
        .filter((c: any) => c.open > 0)
        .slice(0, 3);
    },
  });

  useQuery({
    queryKey: ["is-following", company?.id, user?.id],
    queryFn: async () => {
      if (!user?.id || !company?.id) return false;
      const { data, error } = await supabase
        .from("company_followers")
        .select("id")
        .eq("company_id", company.id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      setIsFollowing(!!data);
      return !!data;
    },
    enabled: !!user?.id && !!company?.id,
  });

  const followMutation = useMutation({
    mutationFn: async () => {
      if (!user) {
        toast({ title: L("Hyni për të ndjekur kompanitë", "Please sign in to follow companies"), variant: "destructive" });
        navigate("/auth");
        throw new Error("Not authenticated");
      }
      if (isFollowing) {
        const { error } = await supabase.from("company_followers").delete().eq("company_id", company.id).eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("company_followers").insert({ company_id: company.id, user_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      setIsFollowing(!isFollowing);
      queryClient.invalidateQueries({ queryKey: ["company", slug] });
      toast({
        title: isFollowing ? L("Nuk e ndiqni më", "Unfollowed company") : L("Po e ndiqni", "Following company"),
        description: isFollowing
          ? L("Nuk do të merrni më njoftime", "You will no longer receive updates")
          : L("Do t'ju njoftojmë për punë të reja", "You'll be notified of new jobs"),
      });
    },
  });

  const socialLinks = (company?.social_links as any) || {};
  const gallery = useMemo(() => galleryUrls(company?.brand_gallery), [company?.brand_gallery]);
  const testimonial = useMemo(() => firstTestimonial(company?.testimonials), [company?.testimonials]);
  const benefits = useMemo(() => benefitList(company?.benefits_summary), [company?.benefits_summary]);
  const hasLife = branded && !!(company?.mission || company?.culture || benefits.length || gallery.length || testimonial);

  const salaryRange = useMemo(() => {
    const vis = (companyJobs || []).filter((j: any) => j.is_salary_visible && j.salary_min);
    if (!vis.length) return null;
    const min = Math.min(...vis.map((j: any) => j.salary_min));
    const max = Math.max(...vis.map((j: any) => j.salary_max || j.salary_min));
    return { min, max };
  }, [companyJobs]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="mx-auto max-w-[1240px] animate-pulse px-4 py-10">
          <div className="mb-6 h-[220px] rounded-3xl bg-muted" />
          <div className="mb-4 h-8 w-1/3 rounded bg-muted" />
          <div className="h-4 w-1/2 rounded bg-muted" />
        </div>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Navigation />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <h2 className="font-display text-2xl font-bold">{L("Kompania nuk u gjet", "Company not found")}</h2>
          <Link to="/companies" className="flex h-11 items-center rounded-[10px] bg-ink px-5 font-semibold text-white">{L("Shfleto kompanitë", "Browse companies")}</Link>
        </div>
      </div>
    );
  }

  if (company.slug !== slug) return <Navigate to={`/companies/${company.slug}`} replace />;

  const c = colorFor(company.name);
  const nJobs = companyJobs?.length || 0;
  const meta = [company.industry, company.location, company.company_size ? L(`${company.company_size} punonjës`, `${company.company_size} employees`) : null].filter(Boolean).join(" · ");
  const jobMeta = (job: any) => [job.location, job.job_type?.replace(/_/g, " "), job.experience_level].filter(Boolean).join(" · ");
  const jobSalary = (job: any) =>
    job.is_salary_visible && job.salary_min
      ? `€${job.salary_min.toLocaleString()}${job.salary_max && job.salary_max !== job.salary_min ? `–${job.salary_max.toLocaleString()}` : ""}`
      : null;

  const tabs = [
    { href: "#about", label: L("Përmbledhje", "Overview") },
    { href: "#jobs", label: L(`Punët (${nJobs})`, `Jobs (${nJobs})`) },
    ...(hasLife ? [{ href: "#life", label: L(`Jeta në ${company.name}`, `Life at ${company.name}`) }] : []),
    { href: "#faq", label: "FAQ" },
  ];

  const faqs = [
    {
      q: L(`A po punëson ${company.name}?`, `Is ${company.name} hiring?`),
      a: nJobs > 0
        ? L(`Po. ${company.name} ka ${nJobs} punë të hapura në jobs.al: ${companyJobs!.slice(0, 3).map((j: any) => j.title).join(", ")}.`, `Yes. ${company.name} has ${nJobs} open job${nJobs === 1 ? "" : "s"} on jobs.al: ${companyJobs!.slice(0, 3).map((j: any) => j.title).join(", ")}.`)
        : L(`Jo për momentin. Ndiqni kompaninë për t'u njoftuar kur publikon një punë të re.`, `Not right now. Follow the company to hear when it posts a new job.`),
    },
    ...(company.location ? [{ q: L(`Ku ndodhet ${company.name}?`, `Where is ${company.name} based?`), a: company.location }] : []),
    ...(salaryRange
      ? [{
          q: L(`Sa paguan ${company.name}?`, `How much does ${company.name} pay?`),
          a: L(`Pagat në njoftimet aktuale janë nga €${salaryRange.min.toLocaleString()} deri në €${salaryRange.max.toLocaleString()} në muaj.`, `Salaries on its current listings range from €${salaryRange.min.toLocaleString()} to €${salaryRange.max.toLocaleString()} a month.`),
        }]
      : []),
  ];

  const seo = companySeo(company, (companyJobs || []).map((j: any) => j.title), language);
  const pageUrl = `https://jobs.al${language === "en" ? "/en" : ""}/companies/${company.slug}`;
  const logo = company.logo_url ? new URL(company.logo_url, "https://jobs.al").href : undefined;

  return (
    <>
      <Helmet>
        <title>{seo.title}</title>
        {companyJobs && !hasCompanyContent(company.description, companyJobs.length) && <meta name="robots" content="noindex, follow" />}
        <meta name="description" content={seo.description} />
        <meta name="keywords" content={seo.keywords} />
        <meta property="og:title" content={seo.title} />
        <meta property="og:description" content={seo.description} />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:locale" content={language === "sq" ? "sq_AL" : "en_US"} />
        {logo && <meta property="og:image" content={logo} />}
        <meta name="twitter:title" content={seo.title} />
        <meta name="twitter:description" content={seo.description} />
        {logo && <meta name="twitter:image" content={logo} />}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: company.name.trim(),
            description: company.description || seo.description,
            logo,
            url: company.website || pageUrl,
            mainEntityOfPage: pageUrl,
            address: company.location ? { "@type": "PostalAddress", addressLocality: seo.city || company.location } : undefined,
            foundingDate: company.founded_year ? String(company.founded_year) : undefined,
            sameAs: Object.values(socialLinks).filter(Boolean),
          })}
        </script>
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
          })}
        </script>
      </Helmet>

      <div className="flex min-h-screen flex-col bg-background">
        <Navigation />

        <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 min-[640px]:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-4 flex gap-2 text-sm text-muted-foreground">
            <Link to="/companies" className="text-ink-soft hover:text-brand-red">{L("Kompanitë", "Companies")}</Link>
            {company.industry && (<><span aria-hidden="true">/</span><span>{company.industry}</span></>)}
            <span aria-hidden="true">/</span>
            <span className="truncate text-ink">{company.name}</span>
          </nav>

          {/* Banner */}
          <div
            className="relative h-[180px] overflow-hidden rounded-3xl bg-ink sm:h-[220px]"
            style={company.banner_url ? { backgroundImage: `url(${company.banner_url})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
            role="img"
            aria-label={L(`Banderola e ${company.name}`, `${company.name} banner`)}
          >
            {!company.banner_url && (
              <>
                <span aria-hidden="true" className="absolute -right-10 -top-16 h-[260px] w-[260px] rounded-full" style={{ background: c.bg, opacity: 0.18 }} />
                <span aria-hidden="true" className="absolute bottom-[-90px] left-[30%] h-[200px] w-[200px] rounded-full bg-brand-red opacity-25" />
              </>
            )}
            {branded && (
              <span className="absolute left-5 top-5 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-ink">{L("Faqe e markës", "Branded page")}</span>
            )}
          </div>

          {/* Identity row */}
          <div className="relative flex flex-wrap items-start gap-x-5 gap-y-3 px-2 sm:px-6">
            <span aria-hidden="true" className="-mt-12 flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-3xl border-4 border-white text-3xl font-bold shadow-[0_10px_30px_rgba(22,24,29,.12)]" style={{ background: c.bg, color: c.fg }}>
              {company.logo_url ? <img src={company.logo_url} alt="" className="h-full w-full object-cover" /> : <span translate="no">{initials(company.name)}</span>}
            </span>
            <div className="flex min-w-0 flex-1 basis-[300px] flex-col gap-1 sm:pt-3">
              <h1 className="m-0 flex flex-wrap items-center gap-2.5 font-display text-3xl tracking-[-1px] sm:text-4xl">
                {company.name}
                {company.is_verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F6EE] px-2.5 py-1 font-sans text-xs font-bold tracking-normal text-[#1F6B3E]" title={L("Kompani e verifikuar", "Verified company")}>
                    <CheckCircle className="h-3.5 w-3.5" />{L("E verifikuar", "Verified")}
                  </span>
                )}
                {company.sponsorship_plan && company.sponsorship_plan !== "none" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF3DF] px-2.5 py-1 font-sans text-xs font-bold capitalize tracking-normal text-[#8A5300]">
                    <Star className="h-3.5 w-3.5" />{company.sponsorship_plan} {L("partner", "partner")}
                  </span>
                )}
              </h1>
              {meta && <span className="text-[15px] text-ink-soft">{meta}</span>}
            </div>
            <div className="flex flex-wrap gap-2 sm:pt-3">
              <button
                type="button"
                onClick={() => followMutation.mutate()}
                disabled={followMutation.isPending}
                className={cn("flex h-12 items-center gap-2 rounded-xl border px-5 font-semibold", isFollowing ? "border-border bg-paper text-ink" : "border-ink bg-white text-ink")}
              >
                <Heart className={cn("h-4 w-4", isFollowing && "fill-current text-brand-red")} />
                {isFollowing ? L("Po e ndiqni", "Following") : L("Ndiq", "Follow")}
              </button>
              {nJobs > 0 && (
                <a href="#jobs" className="flex h-12 items-center rounded-xl bg-brand-red px-5 font-semibold text-white hover:bg-brand-dark">
                  {nJobs === 1 ? L("Shiko 1 punë të hapur", "See 1 open job") : L(`Shiko ${nJobs} punë të hapura`, `See ${nJobs} open jobs`)}
                </a>
              )}
            </div>
          </div>

          <nav aria-label={L("Seksionet e faqes", "Page sections")} className="mt-6 flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]">
            {tabs.map((tab, i) => (
              <a key={tab.label} href={tab.href} className={cn("whitespace-nowrap border-b-2 pb-3 text-[15px] font-semibold", i === 0 ? "border-brand-red text-ink" : "border-transparent text-ink-soft hover:text-ink")}>
                {tab.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-14 px-4 py-10 min-[640px]:px-6 lg:px-8">
          <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-12">
            <section id="about" className="reveal flex scroll-mt-24 flex-col gap-3">
              <h2 className="m-0 font-display text-2xl tracking-[-0.5px]">{L(`Rreth ${company.name}`, `About ${company.name}`)}</h2>
              <p className="m-0 whitespace-pre-wrap text-[17px] leading-relaxed text-ink-soft">
                {company.description || L("Nuk ka ende përshkrim.", "No description yet.")}
              </p>
              {(socialLinks.linkedin || socialLinks.facebook || socialLinks.instagram || company.website) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {company.website && <a href={company.website} target="_blank" rel="noopener noreferrer" className="flex h-10 items-center rounded-[10px] border border-border px-3.5 text-sm font-semibold text-ink">{L("Faqja e internetit", "Website")}</a>}
                  {socialLinks.linkedin && <a href={socialLinks.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border text-ink"><Linkedin className="h-4 w-4" /></a>}
                  {socialLinks.facebook && <a href={socialLinks.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border text-ink"><Facebook className="h-4 w-4" /></a>}
                  {socialLinks.instagram && <a href={socialLinks.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border text-ink"><Instagram className="h-4 w-4" /></a>}
                </div>
              )}
            </section>

            <section id="jobs" className="reveal flex scroll-mt-24 flex-col gap-3">
              <h2 className="m-0 font-display text-2xl tracking-[-0.5px]">{L(`Punë të hapura te ${company.name}`, `Open jobs at ${company.name}`)}</h2>
              {nJobs > 0 ? (
                companyJobs!.map((job: any) => (
                  <Link key={job.id} to={`/jobs/${job.slug}`} className="jx-lift flex items-center gap-4 rounded-2xl border border-border bg-white p-5 text-ink">
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <strong className="text-lg">{job.title}</strong>
                      <span className="text-sm capitalize text-muted-foreground">{jobMeta(job)}</span>
                    </span>
                    {jobSalary(job) && <span className="whitespace-nowrap rounded-lg bg-[#E9F6EE] px-2.5 py-1 text-sm font-semibold text-[#1F6B3E]">{jobSalary(job)}</span>}
                    <span aria-hidden="true" className="text-lg text-brand-red">→</span>
                  </Link>
                ))
              ) : (
                <p className="m-0 text-ink-soft">{L("Nuk ka punë të hapura për momentin.", "No open positions at the moment.")}</p>
              )}
              <div className="mt-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-tint p-5">
                <span className="text-[15px] text-ink">{L(`Merrni njoftim kur ${company.name} publikon një punë të re.`, `Get notified when ${company.name} posts a new job.`)}</span>
                <button
                  type="button"
                  onClick={() => !isFollowing && followMutation.mutate()}
                  disabled={isFollowing || followMutation.isPending}
                  className="h-11 rounded-[10px] bg-brand-red px-5 font-semibold text-white disabled:opacity-60"
                >
                  {isFollowing ? L("Njoftimi është aktiv", "Alert is on") : L("Krijo njoftim", "Create alert")}
                </button>
              </div>
            </section>

            {hasLife && (
              <section id="life" className="reveal flex scroll-mt-24 flex-col gap-5">
                <h2 className="m-0 flex flex-wrap items-center gap-2.5 font-display text-2xl tracking-[-0.5px]">
                  {L(`Jeta në ${company.name}`, `Life at ${company.name}`)}
                  <span className="rounded-full bg-[#FFF3DF] px-2.5 py-1 font-sans text-xs font-bold tracking-normal text-[#8A5300]">{L("Faqe e markës", "Branded page")}</span>
                </h2>
                {gallery.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {gallery.map((src, i) => (
                      <img key={src} src={src} alt="" loading="lazy" className={cn("h-[180px] w-full rounded-2xl object-cover", i === 0 && "col-span-2 sm:col-span-1")} />
                    ))}
                  </div>
                )}
                {(company.mission || company.culture) && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {company.mission && (
                      <div className="flex flex-col gap-1.5 rounded-2xl bg-paper p-5">
                        <strong>{L("Misioni", "Mission")}</strong>
                        <span className="text-[15px] leading-relaxed text-ink-soft">{company.mission}</span>
                      </div>
                    )}
                    {company.culture && (
                      <div className="flex flex-col gap-1.5 rounded-2xl bg-paper p-5">
                        <strong>{L("Kultura", "Culture")}</strong>
                        <span className="text-[15px] leading-relaxed text-ink-soft">{company.culture}</span>
                      </div>
                    )}
                  </div>
                )}
                {benefits.length > 0 && (
                  <div className="flex flex-col gap-2.5">
                    <strong>{L("Përfitimet", "Benefits")}</strong>
                    <div className="flex flex-wrap gap-2">
                      {benefits.map((b) => <span key={b} className="rounded-lg border border-border px-3 py-1.5 text-sm">{b}</span>)}
                    </div>
                  </div>
                )}
                {testimonial && (
                  <figure className="m-0 rounded-2xl border-l-4 border-brand-red bg-paper p-6">
                    <blockquote className="m-0 font-display text-xl leading-snug">"{testimonial.quote}"</blockquote>
                    {(testimonial.name || testimonial.role) && (
                      <figcaption className="mt-3 text-sm text-ink-soft">{[testimonial.name, testimonial.role].filter(Boolean).join(", ")}</figcaption>
                    )}
                  </figure>
                )}
              </section>
            )}

            {sponsoredPosts && sponsoredPosts.length > 0 && (
              <section className="reveal flex flex-col gap-3">
                <h2 className="m-0 font-display text-2xl tracking-[-0.5px]">{L(`Artikuj nga ${company.name}`, `Articles by ${company.name}`)}</h2>
                {sponsoredPosts.map((post: any) => (
                  <Link key={post.id} to={`/blog/${post.slug}`} className="jx-lift flex flex-col gap-1 rounded-2xl border border-border p-5 text-ink">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{L("Sponsorizuar", "Sponsored")}</span>
                    <strong className="text-lg">{post.title}</strong>
                    {post.excerpt && <span className="line-clamp-2 text-sm text-ink-soft">{post.excerpt}</span>}
                  </Link>
                ))}
              </section>
            )}

            <section id="faq" className="reveal flex scroll-mt-24 flex-col">
              <h2 className="m-0 mb-2 font-display text-2xl tracking-[-0.5px]">{L(`Puna te ${company.name}: pyetje të shpeshta`, `Working at ${company.name}: common questions`)}</h2>
              {faqs.map((f, i) => (
                <details key={i} open={i === 0} className="border-t border-border py-4 last:border-b">
                  <summary className="cursor-pointer text-[17px] font-semibold">{f.q}</summary>
                  <p className="m-0 mt-2 text-[15px] leading-relaxed text-ink-soft">{f.a}</p>
                </details>
              ))}
            </section>
          </main>

          <aside className="flex max-w-[360px] flex-1 basis-[300px] flex-col gap-4 lg:sticky lg:top-24">
            <div className="flex flex-col rounded-[20px] border border-border bg-white p-6">
              <strong className="mb-2 text-lg">{L("Të dhëna për kompaninë", "Company facts")}</strong>
              {[
                [L("Industria", "Industry"), company.industry],
                [L("Madhësia", "Size"), company.company_size ? L(`${company.company_size} punonjës`, `${company.company_size} employees`) : null],
                [L("Vendndodhja", "Location"), company.location],
                [L("Themeluar", "Founded"), company.founded_year],
                [L("Faqja", "Website"), company.website ? <a href={company.website} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-red">{company.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a> : null],
                [L("Punë të hapura", "Open jobs"), nJobs],
              ]
                .filter(([, v]) => v !== null && v !== undefined && v !== "")
                .map(([label, value], i) => (
                  <div key={i} className="flex justify-between gap-3 border-t border-border py-3 text-[15px] first-of-type:border-t-0">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="truncate text-right">{value}</span>
                  </div>
                ))}
            </div>
            {!branded && (
              <div className="flex flex-col gap-2.5 rounded-[20px] bg-paper p-6">
                <strong className="text-base">{L(`Punoni te ${company.name}?`, `Work at ${company.name}?`)}</strong>
                <span className="text-sm leading-relaxed text-ink-soft">{L("Menaxhoni këtë faqe, shtoni foto dhe publikoni punë nga llogaria juaj e punëdhënësit.", "Manage this page, add photos and post jobs from your employer account.")}</span>
                <Link to="/pricing" className="mt-1 flex h-11 items-center justify-center rounded-[10px] bg-ink font-semibold text-white">{L("Merrni këtë faqe", "Claim this page")}</Link>
              </div>
            )}
          </aside>
        </div>

        {!branded && similar && similar.length > 0 && (
          <section className="border-t border-border bg-paper">
            <div className="mx-auto max-w-[1240px] px-4 py-14 min-[640px]:px-6 lg:px-8">
              <h2 className="reveal m-0 mb-6 font-display text-3xl tracking-[-1px]">{L("Kompani të ngjashme që punësojnë", "Similar companies hiring")}</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {similar.map((s: any) => (
                  <Link key={s.id} to={`/companies/${s.slug}`} className="reveal jx-lift flex flex-col gap-1 rounded-2xl border border-border bg-white p-5 text-ink">
                    <strong className="text-lg">{s.name}</strong>
                    <span className="text-sm text-muted-foreground">{s.industry} · {s.open === 1 ? L("1 punë e hapur", "1 open job") : L(`${s.open} punë të hapura`, `${s.open} open jobs`)}</span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

      </div>
    </>
  );
};

export default CompanyProfile;
