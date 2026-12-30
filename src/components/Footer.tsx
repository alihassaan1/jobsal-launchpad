import { cityName, categoryName } from "@/lib/seoSlugs";
import { Link } from "@/lib/router";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSocialLinks } from "@/hooks/useSocialLinks";
import { Facebook, Instagram, Linkedin, Twitter, Youtube, Music2 } from "lucide-react";
import JobAlertCard from "./brand/JobAlertCard";
import FacebookCard from "./brand/FacebookCard";

const SOCIAL_FIELDS = [
  { key: "social_facebook", label: "Facebook", Icon: Facebook },
  { key: "social_instagram", label: "Instagram", Icon: Instagram },
  { key: "social_linkedin", label: "LinkedIn", Icon: Linkedin },
  { key: "social_twitter", label: "X", Icon: Twitter },
  { key: "social_youtube", label: "YouTube", Icon: Youtube },
  { key: "social_tiktok", label: "TikTok", Icon: Music2 },
] as const;

export default function Footer() {
  const { t, L } = useLanguage();
  const socials = useSocialLinks() as Record<string, string>;

  const activeSocials = SOCIAL_FIELDS.filter((s) => socials[s.key]);

  return (
    <footer className="border-t border-border bg-paper">
      <div id="job-alert" className="reveal mx-auto max-w-[1240px] px-4 pb-16 pt-12 min-[640px]:px-6 lg:px-8 scroll-mt-20">
        <div className="flex flex-wrap items-stretch gap-5">
          <JobAlertCard className="min-w-0 flex-[999_1_560px]" />
          <div className="flex flex-[1_1_300px]"><FacebookCard placement="footer_card" /></div>
        </div>
      </div>

      <div className="mx-auto max-w-[1240px] px-4 pb-10 min-[640px]:px-6 lg:px-8">
        <div className="grid gap-10 border-t border-border pt-10 md:grid-cols-4">
          <div>
            <Link to="/" translate="no" className="notranslate mb-3 block font-display text-2xl font-bold text-ink">
              jobs<span className="text-brand-red">.al</span>
            </Link>
            <p className="mb-4 max-w-[300px] text-sm leading-relaxed text-ink-soft">
              {L("Punë në Shqipëri, për ata që jetojnë këtu dhe ata që duan të vijnë.", "Jobs in Albania, for people who live here and people who want to.")}
            </p>
            <div className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} jobs.al. All rights reserved.
            </div>
          </div>
          <div>
            <h3 className="mb-4 font-display font-semibold">{t('footer.forJobSeekers')}</h3>
            <ul className="space-y-2 text-sm text-ink-soft">
              <li><Link to="/jobs" className="transition-colors hover:text-brand-red">{t('footer.browseJobs')}</Link></li>
              <li><Link to="/blog" className="transition-colors hover:text-brand-red">{t('footer.careerAdvice')}</Link></li>
              <li><Link to="/resume-templates" className="transition-colors hover:text-brand-red">{t('footer.resumeTemplates')}</Link></li>
              <li><Link to="/resume-builder" className="transition-colors hover:text-brand-red">{t('footer.aiResumeBuilder')}</Link></li>
              <li><Link to="/companies" className="transition-colors hover:text-brand-red">{t('footer.exploreCompanies')}</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-4 font-display font-semibold">{t('footer.forEmployers')}</h3>
            <ul className="space-y-2 text-sm text-ink-soft">
              <li><Link to="/setup-company" className="transition-colors hover:text-brand-red">{t('footer.postJob')}</Link></li>
              <li><Link to="/pricing" className="transition-colors hover:text-brand-red">{t('footer.pricingPlans')}</Link></li>
              <li><Link to="/dashboard" className="transition-colors hover:text-brand-red">{t('footer.employerDashboard')}</Link></li>
              <li><Link to="/auth?type=employer" className="transition-colors hover:text-brand-red">{t('footer.employerSignup')}</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-4 font-display font-semibold">{t('footer.company')}</h3>
            <ul className="space-y-2 text-sm text-ink-soft">
              <li><Link to="/companies" className="transition-colors hover:text-brand-red">{t('footer.topCompanies')}</Link></li>
              <li><Link to="/blog" className="transition-colors hover:text-brand-red">{t('nav.blog')}</Link></li>
              {socials.social_facebook && (
                <li>
                  <a href={socials.social_facebook} data-fb-placement="footer_link" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 transition-colors hover:text-brand-red">
                    <Facebook className="h-4 w-4 text-[#1877F2]" /> Facebook
                  </a>
                </li>
              )}
              <li><a href="mailto:info@jobs.al" className="transition-colors hover:text-brand-red">{t('footer.contactUs')}</a></li>
              <li><Link to="/privacy" className="transition-colors hover:text-brand-red">{t('footer.privacyPolicy')}</Link></li>
              <li><Link to="/terms" className="transition-colors hover:text-brand-red">{t('footer.termsOfService')}</Link></li>
            </ul>
          </div>
        </div>

        <nav aria-label={L("Punë sipas qytetit dhe fushës", "Jobs by city and field")} className="mt-8 flex flex-col gap-3 border-t border-border pt-8 text-sm text-ink-soft">
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <strong className="text-ink">{L("Punë sipas qytetit", "Jobs by city")}</strong>
            {["tirana", "durres", "shkoder", "vlore", "berat", "elbasan", "fier", "sarande", "korce", "remote"].map((c) => (
              <Link key={c} to={`/jobs/location/${c}`} className="transition-colors hover:text-brand-red">{cityName(c)}</Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <strong className="text-ink">{L("Punë sipas fushës", "Jobs by field")}</strong>
            {["technology", "sales", "engineering", "marketing", "finance", "hospitality", "healthcare", "construction", "customer-service", "manufacturing", "logistics", "education"].map((c) => (
              <Link key={c} to={`/jobs/category/${c}`} className="transition-colors hover:text-brand-red">{categoryName(c)}</Link>
            ))}
          </div>
        </nav>

        <div className="mt-8 border-t border-border pt-8">
          <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
            <p className="text-sm text-muted-foreground">{t('footer.madeWith')}</p>
            {activeSocials.length > 0 && (
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                {activeSocials.map(({ key, label, Icon }) => (
                  <a
                    key={key}
                    href={socials[key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    data-fb-placement={key === "social_facebook" ? "footer_icon" : undefined}
                    className="transition-colors hover:text-brand-red"
                  >
                    <Icon className="h-5 w-5" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
