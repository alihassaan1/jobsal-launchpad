import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { Search, CheckCircle, Star } from "lucide-react";
import { Link } from "@/lib/router";
import { useLanguage } from "@/contexts/LanguageContext";
import { ALBANIAN_CITIES } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const INDUSTRIES = [
  { sq: "Të gjitha", en: "All" },
  { sq: "Teknologji", en: "Technology" },
  { sq: "Financa & Banka", en: "Finance & Banking" },
  { sq: "Shëndetësi", en: "Healthcare" },
  { sq: "Arsim", en: "Education" },
  { sq: "Shitje me Pakicë & E-commerce", en: "Retail & E-commerce" },
  { sq: "Prodhim", en: "Manufacturing" },
  { sq: "Ndërtim", en: "Construction" },
  { sq: "Turizëm & Hoteleri", en: "Tourism & Hospitality" },
  { sq: "Telekomunikacion", en: "Telecommunications" },
  { sq: "Pasuri e Patundshme", en: "Real Estate" },
  { sq: "Marketing & Reklama", en: "Marketing & Advertising" },
  { sq: "Juridik", en: "Legal" },
  { sq: "Konsulencë", en: "Consulting" },
  { sq: "Energji", en: "Energy" },
  { sq: "Transport & Logjistikë", en: "Transportation & Logistics" },
  { sq: "HOREKA", en: "HOREKA" },
  { sq: "Call Center", en: "Call Center" },
  { sq: "Banka & Sigurime", en: "Banking & Insurance" },
];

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

const PAGE = 12;

const Companies = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [industryFilter, setIndustryFilter] = useState("All");
  const [locationFilter, setLocationFilter] = useState("All Locations");
  const [openOnly, setOpenOnly] = useState(true);
  const [visible, setVisible] = useState(PAGE);
  const { language, t, L } = useLanguage();

  const { data: companies, isLoading } = useQuery({
    queryKey: ["companies", searchTerm],
    queryFn: async () => {
      let query = supabase
        .from("companies_public")
        .select(`*, jobs(count)`)
        .eq("jobs.is_active", true)
        .order("is_sponsored", { ascending: false })
        .order("sponsorship_plan", { ascending: false })
        .order("followers_count", { ascending: false })
        .not("name", "ilike", "%(Draft)%")
        .eq("is_verified", true);

      if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,industry.ilike.%${searchTerm}%,location.ilike.%${searchTerm}%`);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const openCount = (c: any) => c.jobs?.[0]?.count || 0;
  const withOpenJobs = useMemo(() => (companies || []).filter((c: any) => openCount(c) > 0).length, [companies]);

  const filteredCompanies = (companies || []).filter((company: any) => {
    const matchesIndustry = industryFilter === "All" || company.industry === industryFilter;
    const matchesLocation = locationFilter === "All Locations" || company.location?.includes(locationFilter);
    const matchesOpen = !openOnly || openCount(company) > 0;
    return matchesIndustry && matchesLocation && matchesOpen;
  });

  const sponsorBadge = (plan: string) =>
    plan && plan !== "none" ? (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#FFF3DF] px-2 py-0.5 text-xs font-bold capitalize text-[#8A5300]">
        <Star className="h-3 w-3" />
        {plan}
      </span>
    ) : null;

  return (
    <>
      <Helmet>
        <title>{language === "sq" ? "Kompanitë Top që Punësojnë në Shqipëri | Jobs.al" : "Companies Hiring in Albania | Employer Directory | Jobs.al"}</title>
        <meta name="description" content={language === "sq"
          ? "Eksploro kompanitë e verifikuara që punësojnë në Shqipëri. Gjej profile punëdhënësish, kulturën e kompanisë dhe pozicione të hapura."
          : "Discover top employers & employment companies hiring in Albania. Browse company profiles, open positions, culture & benefits. Find your ideal workplace in Tirana & beyond."
        } />
        <meta name="keywords" content="companies in albania, employers albania, hiring companies tirana, top employers, albanian companies, company directory, employment company in albania, companies hiring in albania, banking companies albania, hotel companies albania" />
        <meta property="og:title" content={language === "sq" ? "Kompani që Punësojnë në Shqipëri | Jobs.al" : "Companies Hiring in Albania | Jobs.al"} />
        <meta property="og:description" content="Discover top employers and companies hiring in Albania. Browse profiles and open positions." />
        <meta property="og:url" content="https://jobs.al/companies" />
        <meta property="og:image" content="https://jobs.al/og-image.jpg" />
        <link rel="canonical" href="https://jobs.al/companies" />
      </Helmet>

      <div className="flex min-h-screen flex-col bg-background">
        <Navigation />

        <section className="border-b border-border bg-paper">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-5 px-4 pb-10 pt-14 min-[640px]:px-6 lg:px-8">
            <h1 className="m-0 font-display text-4xl leading-[1.04] tracking-[-1.6px] sm:text-[56px]">
              {L("Kompanitë që punësojnë në Shqipëri", "Companies hiring in Albania")}
            </h1>
            <p className="m-0 text-lg text-ink-soft">
              {isLoading ? " " : L(`${withOpenJobs} kompani kanë punë të hapura tani.`, `${withOpenJobs} companies have open jobs right now.`)}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex h-[52px] max-w-[460px] flex-[1_1_320px] items-center gap-2.5 rounded-xl border border-border bg-white px-3.5">
                <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
                <span className="sr-only">{L("Emri i kompanisë", "Company name")}</span>
                <input
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setVisible(PAGE); }}
                  placeholder={t("companies.searchPlaceholder")}
                  className="w-full border-0 bg-transparent text-base outline-none"
                />
              </label>
              <select
                value={locationFilter}
                onChange={(e) => { setLocationFilter(e.target.value); setVisible(PAGE); }}
                aria-label={L("Qyteti", "City")}
                className="h-[52px] rounded-xl border border-border bg-white px-3 text-[15px]"
              >
                <option value="All Locations">{t("jobs.allLocations")}</option>
                {ALBANIAN_CITIES.map((city) => (
                  <option key={city.key} value={city.en}>{L(city.sq, city.en)}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-[15px] text-ink-soft">
                <input type="checkbox" checked={openOnly} onChange={(e) => { setOpenOnly(e.target.checked); setVisible(PAGE); }} className="h-[18px] w-[18px] accent-brand-red" />
                {L("Vetëm kompanitë me punë të hapura", "Only companies with open jobs")}
              </label>
            </div>
            <nav aria-label={L("Industritë", "Industries")} className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {INDUSTRIES.map((ind) => {
                const active = industryFilter === ind.en;
                return (
                  <button
                    key={ind.en}
                    onClick={() => { setIndustryFilter(ind.en); setVisible(PAGE); }}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium",
                      active ? "border-ink bg-ink text-white" : "border-border bg-white text-ink"
                    )}
                  >
                    {L(ind.sq, ind.en)}
                  </button>
                );
              })}
            </nav>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1240px] px-4 pb-8 pt-12 min-[640px]:px-6 lg:px-8">
          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="h-[150px] animate-pulse rounded-[20px] bg-muted" />)}
            </div>
          ) : filteredCompanies.length > 0 ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredCompanies.slice(0, visible).map((company: any) => {
                  const c = colorFor(company.name);
                  const n = openCount(company);
                  return (
                    <Link key={company.id} to={`/companies/${company.slug}`} className="reveal jx-lift flex flex-col gap-4 rounded-[20px] border border-border bg-white p-6 text-ink">
                      <div className="flex items-center gap-3.5">
                        <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-lg font-bold" style={{ background: c.bg, color: c.fg }}>
                          {company.logo_url ? <img src={company.logo_url} alt="" className="h-full w-full object-cover" /> : initials(company.name)}
                        </span>
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <strong className="flex items-center gap-1.5 truncate text-lg">
                            <span className="truncate">{company.name}</span>
                            {company.is_verified && <CheckCircle className="h-4 w-4 shrink-0 text-[#1F8A4C]" aria-label={t("companies.verified")} />}
                          </strong>
                          <span className="truncate text-sm text-muted-foreground">{[company.industry, company.location].filter(Boolean).join(" · ")}</span>
                        </span>
                      </div>
                      {sponsorBadge(company.sponsorship_plan) && <div>{sponsorBadge(company.sponsorship_plan)}</div>}
                      <div className="mt-auto flex items-center justify-between border-t border-border pt-3.5 text-[15px] font-semibold">
                        <span className={n > 0 ? "text-[#1F6B3E]" : "text-muted-foreground"}>
                          {n === 1 ? L("1 punë e hapur", "1 open job") : L(`${n} punë të hapura`, `${n} open jobs`)}
                        </span>
                        <span className="text-brand-red">{L("Shiko →", "View →")}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
              {filteredCompanies.length > visible && (
                <div className="mt-8 flex justify-center">
                  <button onClick={() => setVisible((v) => v + PAGE)} className="h-[52px] rounded-xl border border-ink px-7 font-semibold text-ink">
                    {L("Shfaq më shumë kompani", "Show more companies")}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-[20px] border border-dashed border-border py-14 text-center">
              <h3 className="mb-2 text-xl font-semibold">{t("companies.noCompanies")}</h3>
              <p className="text-muted-foreground">{L("Provoni të ndryshoni kërkimin.", "Try adjusting your search.")}</p>
            </div>
          )}
        </section>

        <section className="mx-auto w-full max-w-[1240px] px-4 pb-16 pt-8 min-[640px]:px-6 lg:px-8 lg:pb-24">
          <div className="reveal flex flex-wrap items-center justify-between gap-8 rounded-[28px] border border-border bg-paper p-8 sm:px-14 sm:py-12">
            <div className="flex max-w-[640px] flex-col gap-2.5">
              <h2 className="m-0 font-display text-3xl tracking-[-1px]">{L("Mungon kompania juaj?", "Is your company missing?")}</h2>
              <p className="m-0 text-[17px] leading-relaxed text-ink-soft">
                {L("Krijoni falas faqen e kompanisë dhe publikoni punën e parë këtë muaj pa kosto.", "Create a free company page and post your first job this month at no cost.")}
              </p>
            </div>
            <Link to="/pricing" className="flex h-14 items-center rounded-xl bg-brand-red px-7 text-[17px] font-semibold text-white hover:bg-brand-dark">
              {L("Shtoni kompaninë tuaj", "Add your company")}
            </Link>
          </div>
        </section>

        <Footer />
      </div>
    </>
  );
};

export default Companies;
