import { citySlug, cityName } from "@/lib/seoSlugs";
import BannerSlot from "@/components/BannerSlot";
import { sanitizeBasicHtml } from "@/lib/sanitizeHtml";
import { trackPageView } from "@/lib/pageView";
import { htmlToPlainText } from "@/lib/utils";
import { useParams } from "react-router-dom";
import { Link, useNavigate } from "@/lib/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Bookmark, Share2, Building2, Facebook, Eye, Users as UsersIcon, Clock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSocialLinks } from "@/hooks/useSocialLinks";
import { useEffect, useState } from "react";
import ApplyToJobDialog from "@/components/ApplyToJobDialog";
import { Helmet } from "react-helmet";
import Navigation from "@/components/Navigation";
import { toast } from "sonner";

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

function Fact({ label, value }: { label: string; value?: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-3 border-t border-border py-3 text-[15px] first:border-t-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

const JobDetail = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, userRole } = useAuth();
  const { L } = useLanguage();
  const { social_facebook: fbUrl } = useSocialLinks();
  const queryClient = useQueryClient();
  const [isApplyDialogOpen, setIsApplyDialogOpen] = useState(false);
  const [alertEmail, setAlertEmail] = useState("");
  const [alertStatus, setAlertStatus] = useState<"idle" | "sending" | "sent">("idle");

  const { data: job, isLoading } = useQuery({
    queryKey: ["job", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs_public")
        .select(`*, companies:companies_public(name, slug, logo_url, description, website, location)`)
        .eq("slug", slug)
        .single();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (job?.id) void trackPageView("job", job.id);
  }, [job?.id]);

  // The mobile apply bar is fixed to the bottom, so leave room under the site footer.
  useEffect(() => {
    document.body.classList.add("pb-20", "sm:pb-0");
    return () => document.body.classList.remove("pb-20", "sm:pb-0");
  }, []);

  const { data: relatedJobs } = useQuery({
    queryKey: ["relatedJobs", job?.category, job?.location],
    enabled: !!job?.category,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs_public")
        .select(`*, companies:companies_public(name, logo_url)`)
        .eq("category", job!.category)
        .eq("is_active", true)
        .neq("id", job!.id)
        .limit(3);
      if (error) throw error;
      return data;
    },
  });

  // Views and applications are private: admins, and employers of the company that posted the job.
  // The jobs table's own access rules return the row only to them, so other employers see nothing.
  const canSeeStats = !!user && (userRole === "admin" || userRole === "employer" || job?.posted_by === user.id);
  const { data: jobStats } = useQuery({
    queryKey: ["jobStats", job?.id, user?.id],
    enabled: !!job?.id && canSeeStats,
    queryFn: async () => {
      const { data, error } = await supabase.from("jobs").select("views_count, applications_count").eq("id", job!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: hasApplied } = useQuery({
    queryKey: ["hasApplied", job?.id, user?.id],
    enabled: !!job?.id && !!user?.id && userRole === "job_seeker",
    queryFn: async () => {
      const { data } = await supabase.from("applications").select("id").eq("job_id", job!.id).eq("applicant_id", user!.id).maybeSingle();
      return !!data;
    },
  });

  const { data: isSaved } = useQuery({
    queryKey: ["isSaved", job?.id, user?.id],
    enabled: !!job?.id && !!user?.id,
    queryFn: async () => {
      const { data } = await supabase.from("saved_jobs").select("id").eq("job_id", job!.id).eq("user_id", user!.id).maybeSingle();
      return !!data;
    },
  });

  const handleToggleSave = async () => {
    if (!user) return navigate("/auth");
    if (!job?.id) return;
    if (isSaved) {
      const { error } = await supabase.from("saved_jobs").delete().eq("user_id", user.id).eq("job_id", job.id);
      if (error) return toast.error("Failed to remove");
      toast.success("Removed from saved jobs");
    } else {
      const { error } = await supabase.from("saved_jobs").insert({ user_id: user.id, job_id: job.id });
      if (error) return toast.error("Failed to save");
      toast.success("Job saved");
    }
    queryClient.invalidateQueries({ queryKey: ["isSaved", job.id, user.id] });
  };

  const handleApply = () => {
    if (!user) return navigate("/auth");
    if (userRole !== "job_seeker") return toast.error("Only job seekers can apply to jobs");
    setIsApplyDialogOpen(true);
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({ title: job?.title, text: `Check out this job: ${job?.title} at ${job?.companies?.name}`, url: window.location.href });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast.success(L("Lidhja u kopjua", "Link copied"));
    }
  };

  const handleJobAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertEmail) return;
    setAlertStatus("sending");
    const { error } = await supabase.functions.invoke("subscribe", {
      body: { email: alertEmail, field: job?.category || undefined, city: job?.location || undefined, language: L("sq", "en"), source: "job_page" },
    });
    if (error) {
      toast.error(L("Diçka shkoi keq", "Something went wrong"));
      setAlertStatus("idle");
    } else {
      setAlertStatus("sent");
    }
  };

  const salaryLabel = job && job.is_salary_visible && job.salary_min
    ? `€${job.salary_min.toLocaleString()}${job.salary_max && job.salary_max !== job.salary_min ? `–${job.salary_max.toLocaleString()}` : ""}`
    : null;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="mx-auto max-w-[1240px] px-4 py-10">
          <div className="animate-pulse space-y-4">
            <div className="h-32 rounded-2xl bg-muted" />
            <div className="h-64 rounded-2xl bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background text-center">
        <Navigation />
        <p className="text-xl">{L("Puna nuk u gjet", "Job not found")}</p>
        <Button asChild><Link to="/jobs">{L("Shfleto punët", "Browse jobs")}</Link></Button>
      </div>
    );
  }

  const color = avatarColor(job.companies?.name || job.title);
  const jobTypeLabel = job.job_type?.replace(/_/g, " ");

  return (
    <>
      <Helmet>
        <title>{job.seo_title || `${job.title} at ${job.companies?.name} | Jobs.al`}</title>
        <meta name="description" content={job.seo_description || `Apply for ${job.title} position at ${job.companies?.name} in ${job.location}. ${htmlToPlainText(job.description).substring(0, 150)}...`} />
        <meta name="keywords" content={`${job.title}, ${job.category}, ${job.location}, ${job.companies?.name}, ${job.skills?.slice(0, 5).join(", ")}`} />
        <meta property="og:title" content={`${job.title} at ${job.companies?.name}`} />
        <meta property="og:description" content={htmlToPlainText(job.description).substring(0, 200)} />
        <meta property="og:type" content="article" />
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "JobPosting",
            title: job.title,
            description: job.description,
            datePosted: job.created_at,
            employmentType: ({ full_time: "FULL_TIME", part_time: "PART_TIME", contract: "CONTRACTOR", freelance: "CONTRACTOR", internship: "INTERN" } as Record<string, string>)[job.job_type] || "OTHER",
            validThrough: job.application_deadline || undefined,
            directApply: true,
            jobLocationType: job.is_remote ? "TELECOMMUTE" : undefined,
            applicantLocationRequirements: job.is_remote ? { "@type": "Country", name: "Albania" } : undefined,
            hiringOrganization: { "@type": "Organization", name: job.companies?.name, logo: job.companies?.logo_url },
            jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: citySlug(job.location) ? cityName(citySlug(job.location)!) : job.location, addressCountry: citySlug(job.location) || /albania|shqip/i.test(job.location || "") ? "AL" : undefined } },
            baseSalary: job.is_salary_visible && job.salary_min && job.salary_max
              ? { "@type": "MonetaryAmount", currency: "EUR", value: { "@type": "QuantitativeValue", minValue: job.salary_min, maxValue: job.salary_max, unitText: "MONTH" } }
              : undefined,
          })}
        </script>
      </Helmet>

      <div className="flex min-h-screen flex-col bg-background">
        <Navigation />

        <section className="border-b border-border bg-paper">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 py-9 min-[640px]:px-6 lg:px-8">
            <nav aria-label="Breadcrumb" className="flex gap-2 text-sm text-muted-foreground">
              <Link to="/jobs" className="text-ink-soft hover:text-brand-red">{L("Punë", "Jobs")}</Link>
              <span aria-hidden="true">/</span>
              <span className="truncate">{job.title}</span>
            </nav>
            <div className="flex flex-wrap items-start gap-6">
              <span aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[20px] border text-2xl font-bold" style={{ background: color.bg, color: color.fg, borderColor: "#D6E3F5" }}>
                <span translate="no">{initials(job.companies?.name)}</span>
              </span>
              <div className="flex min-w-0 flex-1 basis-[420px] flex-col gap-2.5">
                {job.companies?.slug ? (
                  <Link to={`/companies/${job.companies.slug}`} className="text-base font-semibold text-ink-soft hover:text-brand-red">{job.companies.name}</Link>
                ) : (
                  <span className="text-base font-semibold text-ink-soft">{job.companies?.name}</span>
                )}
                <h1 className="m-0 font-display text-4xl leading-[1.04] tracking-[-1.2px] sm:text-5xl">{job.title}</h1>
                <div className="mt-1.5 flex flex-wrap gap-2 text-sm text-ink-soft">
                  <span className="rounded-lg border border-border bg-white px-3 py-1.5">{job.location}{job.is_remote ? ` · ${L("Në distancë", "Remote")}` : ""}</span>
                  <span className="rounded-lg border border-border bg-white px-3 py-1.5 capitalize">{jobTypeLabel}</span>
                  {job.experience_level && <span className="rounded-lg border border-border bg-white px-3 py-1.5 capitalize">{job.experience_level}</span>}
                  {salaryLabel && <span className="whitespace-nowrap rounded-lg bg-[#E9F6EE] px-3 py-1.5 font-semibold text-[#1F6B3E]">{salaryLabel} {L("/ muaj", "/ month")}</span>}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="h-12 gap-2 rounded-[10px] border-border" onClick={handleToggleSave}>
                  <Bookmark className={`h-[18px] w-[18px] ${isSaved ? "fill-current" : ""}`} />
                  {isSaved ? L("Ruajtur", "Saved") : L("Ruaj", "Save")}
                </Button>
                <Button variant="outline" size="icon" className="h-12 w-12 rounded-[10px] border-border" aria-label={L("Ndaj punën", "Share job")} onClick={handleShare}>
                  <Share2 className="h-[18px] w-[18px]" />
                </Button>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-14 px-4 py-12 min-[640px]:px-6 lg:px-8">
          <article className="flex min-w-0 flex-[999_1_560px] flex-col gap-9 text-[17px] leading-relaxed text-ink-soft">
            <section className="reveal flex flex-col gap-3">
              <h2 className="m-0 font-display text-2xl tracking-[-0.5px] text-ink">{L("Rreth pozicionit", "About the role")}</h2>
              <div className="prose prose-neutral max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeBasicHtml(job.description) }} />
            </section>

            {job.requirements && (
              <section className="reveal flex flex-col gap-3">
                <h2 className="m-0 font-display text-2xl tracking-[-0.5px] text-ink">{L("Çfarë ju nevojitet", "What you need")}</h2>
                <div className="prose prose-neutral max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeBasicHtml(job.requirements) }} />
              </section>
            )}

            {job.responsibilities && (
              <section className="reveal flex flex-col gap-3">
                <h2 className="m-0 font-display text-2xl tracking-[-0.5px] text-ink">{L("Përgjegjësitë", "Responsibilities")}</h2>
                <div className="prose prose-neutral max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeBasicHtml(job.responsibilities) }} />
              </section>
            )}

            {job.skills && job.skills.length > 0 && (
              <section className="reveal flex flex-col gap-3">
                <h2 className="m-0 font-display text-2xl tracking-[-0.5px] text-ink">{L("Aftësi të kërkuara", "Required skills")}</h2>
                <div className="flex flex-wrap gap-2">
                  {job.skills.map((skill: string, idx: number) => (
                    <span key={idx} className="rounded-lg bg-muted px-3 py-1.5 text-sm text-ink">{skill}</span>
                  ))}
                </div>
              </section>
            )}

            {job.benefits && job.benefits.length > 0 && (
              <section className="reveal flex flex-col gap-3">
                <h2 className="m-0 font-display text-2xl tracking-[-0.5px] text-ink">{L("Çfarë përfitoni", "What you get")}</h2>
                <div className="grid grid-cols-1 gap-3 text-[15px] sm:grid-cols-3">
                  {job.benefits.map((benefit: string, idx: number) => (
                    <div key={idx} className="flex flex-col gap-2 rounded-2xl bg-paper p-[18px]">
                      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#CF1F2A" strokeWidth="1.8"><path d="m5 12 4 4 10-10" /></svg>
                      <strong className="text-ink">{benefit}</strong>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {canSeeStats && jobStats && (
              <section className="reveal flex items-center justify-around rounded-2xl border border-border py-4 text-center">
                <div>
                  <div className="text-2xl font-bold text-brand-red">{jobStats?.views_count ?? 0}</div>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground"><Eye className="h-3.5 w-3.5" /> {L("Shikime", "Views")}</div>
                </div>
                <div className="h-10 w-px bg-border" />
                <div>
                  <div className="text-2xl font-bold text-brand-red">{jobStats?.applications_count ?? 0}</div>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground"><UsersIcon className="h-3.5 w-3.5" /> {L("Aplikime", "Applications")}</div>
                </div>
              </section>
            )}

            <section className="reveal flex flex-wrap items-center gap-5 rounded-[20px] border border-border p-7">
              <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-bold" style={{ background: color.bg, color: color.fg }}>
                <span translate="no">{initials(job.companies?.name)}</span>
              </span>
              <div className="flex min-w-0 flex-1 basis-[260px] flex-col gap-0.5">
                <strong className="text-lg text-ink">{job.companies?.name}</strong>
                <span className="text-[15px] text-muted-foreground">{job.companies?.description ? htmlToPlainText(job.companies.description).slice(0, 80) : job.location}</span>
              </div>
              <Link to={job.companies?.slug ? `/companies/${job.companies.slug}` : "/companies"} className="flex h-11 items-center rounded-[10px] border border-border px-[18px] text-[15px] font-semibold text-ink">
                {L("Profili i kompanisë dhe të gjitha punët", "Company profile and all jobs")}
              </Link>
            </section>

            <div className="reveal flex flex-wrap items-stretch gap-4">
              <form onSubmit={handleJobAlertSubmit} className="flex flex-1 basis-[280px] flex-col gap-3 rounded-[20px] bg-brand-tint p-[22px]">
                <strong className="font-display text-xl leading-tight">{L("Merrni punë si kjo me email", "Get jobs like this by email")}</strong>
                <span className="text-sm leading-relaxed text-ink-soft">
                  {L(`Punë të reja në ${job.category || "këtë fushë"}, një herë në javë. Falas, ndalo kur të duash.`, `New ${job.category || "jobs like this"} jobs, once a week. Free, stop anytime.`)}
                </span>
                {alertStatus === "sent" ? (
                  <p className="m-0 text-sm font-medium text-[#1F6B3E]">{L("Kontrolloni email-in për të konfirmuar.", "Check your inbox to confirm.")}</p>
                ) : (
                  <>
                    <label className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
                      {L("Email", "Email")}
                      <input
                        type="email"
                        required
                        value={alertEmail}
                        onChange={(e) => setAlertEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="h-[46px] rounded-[10px] border border-[#F2C9CC] bg-white px-3.5 text-[15px] text-ink outline-none"
                      />
                    </label>
                    <button type="submit" disabled={alertStatus === "sending"} className="h-[46px] rounded-[10px] bg-brand-red text-[15px] font-semibold text-white disabled:opacity-60">
                      {alertStatus === "sending" ? L("Duke dërguar…", "Sending…") : L("Më dërgo punë", "Send me jobs")}
                    </button>
                  </>
                )}
              </form>
              {fbUrl && (
              <div data-fb-placement="job_form_side" className="relative hidden flex-1 basis-[280px] overflow-hidden rounded-[20px] border border-border bg-white p-[22px] min-[1025px]:hidden lg:flex lg:flex-col lg:gap-3.5">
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
            </div>
          </article>

          <aside className="flex lg:sticky lg:top-24 lg:self-start max-w-[380px] flex-1 basis-[320px] flex-col gap-4">
            <div className="flex flex-col gap-4 rounded-[20px] border border-border bg-white p-7 shadow-[0_16px_40px_rgba(22,24,29,.06)]">
              {salaryLabel && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm text-muted-foreground">{L("Paga", "Salary")}</span>
                  <strong className="font-display text-[30px] tracking-[-0.8px]">{salaryLabel}</strong>
                  <span className="text-sm text-muted-foreground">{L("në muaj, bruto", "per month, gross")}</span>
                </div>
              )}
              <Button
                onClick={handleApply}
                disabled={hasApplied || !job.is_active}
                className="h-14 rounded-xl bg-brand-red text-[17px] font-semibold hover:bg-brand-dark"
              >
                {hasApplied ? L("Keni aplikuar tashmë", "Already applied") : job.is_active ? L("Apliko tani", "Apply now") : L("Pozicioni u mbyll", "Position closed")}
              </Button>
              <span className="text-center text-sm text-ink-soft">{L("Apliko me CV-në tënde në jobs.al ose ngarko një PDF", "Apply with your jobs.al CV or upload a PDF")}</span>
              <div>
                <Fact label={L("Lloji i punës", "Job type")} value={<span className="capitalize">{jobTypeLabel}</span>} />
                <Fact label={L("Niveli", "Level")} value={<span className="capitalize">{job.experience_level}</span>} />
                <Fact label={L("Fusha", "Field")} value={job.category} />
                {job.application_deadline && (
                  <Fact label={L("Afati", "Apply by")} value={<strong>{new Date(job.application_deadline).toLocaleDateString(L("sq-AL", "en-GB"), { day: "numeric", month: "short", year: "numeric" })}</strong>} />
                )}
                <Fact label={L("Publikuar", "Posted")} value={new Date(job.created_at).toLocaleDateString(L("sq-AL", "en-GB"), { day: "numeric", month: "short", year: "numeric" })} />
              </div>
            </div>

            <BannerSlot placement="job_detail_sidebar" />

            {fbUrl && (
            <div data-fb-placement="job_sidebar" className="relative flex flex-col gap-3.5 overflow-hidden rounded-[20px] border border-border bg-white p-[22px]">
              <span aria-hidden="true" className="absolute -bottom-16 -right-11 h-[130px] w-[130px] rounded-full bg-[#EAF2FE]" />
              <div className="relative flex items-center gap-3">
                <Facebook className="h-10 w-10 shrink-0 rounded-full bg-[#1877F2] p-2 text-white" />
                <span>
                  <strong className="block text-base">{L("Njihni dikë që i përshtatet?", "Know someone who fits?")}</strong>
                  <span className="text-[13px] text-ink-soft"><strong className="text-ink">4,000</strong> {L("persona e ndjekin tashmë", "people already follow")}</span>
                </span>
              </div>
              <p className="relative m-0 text-sm leading-relaxed text-ink-soft">
                {L("Ndajeni këtë punë, ose ndiqni jobs.al për të parë punë të reja çdo ditë në Facebook.", "Share this job, or follow jobs.al to see new jobs in your Facebook feed every day.")}
              </p>
              <a href={fbUrl} target="_blank" rel="noreferrer" className="relative flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[#1877F2] font-semibold text-white">
                {L("Ndiqni në Facebook", "Follow on Facebook")}
              </a>
            </div>
            )}
          </aside>
        </div>

        {relatedJobs && relatedJobs.length > 0 && (
          <section className="border-t border-border bg-paper">
            <div className="mx-auto max-w-[1240px] px-4 py-16 min-[640px]:px-6 lg:px-8">
              <h2 className="reveal m-0 mb-6 font-display text-[32px] tracking-[-1px]">{L(`Punë të ngjashme në ${job.location}`, `Similar jobs in ${job.location}`)}</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {relatedJobs.map((rj: any) => (
                  <Link key={rj.id} to={`/jobs/${rj.slug}`} className="jx-lift reveal flex flex-col gap-1.5 rounded-2xl border border-border bg-white p-[22px]">
                    <span className="text-sm text-muted-foreground">{rj.companies?.name}</span>
                    <strong className="text-lg">{rj.title}</strong>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}


        {/* Mobile sticky apply bar */}
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-border bg-white p-3 shadow-[0_-8px_24px_rgba(22,24,29,.08)] sm:hidden">
          <span className="flex flex-1 flex-col">
            {salaryLabel && <strong className="text-base">{salaryLabel}</strong>}
            {job.application_deadline && (
              <span className="text-xs text-muted-foreground">
                {L("Afati", "Apply by")} {new Date(job.application_deadline).toLocaleDateString()}
              </span>
            )}
          </span>
          <Button onClick={handleApply} disabled={hasApplied || !job.is_active} className="h-12 rounded-xl bg-brand-red px-6 font-semibold">
            {hasApplied ? L("Aplikuar", "Applied") : L("Apliko tani", "Apply now")}
          </Button>
        </div>
      </div>

      {job && <ApplyToJobDialog job={job} isOpen={isApplyDialogOpen} onClose={() => setIsApplyDialogOpen(false)} />}
    </>
  );
};

export default JobDetail;
