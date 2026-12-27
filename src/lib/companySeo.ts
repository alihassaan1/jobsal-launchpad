import { citySlug, cityName } from "@/lib/seoSlugs";

const clip = (s: string, max = 160) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…`);
const plain = (s?: string | null) => (s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

type Company = { name: string; industry?: string | null; location?: string | null; description?: string | null };

/** Search title, description and keywords for a company page, built only from what the company has entered. */
export function companySeo(company: Company, jobTitles: string[], lang: "sq" | "en") {
  const sq = lang === "sq";
  const name = company.name.trim();
  const slug = citySlug(company.location);
  const city = slug && slug !== "remote" ? cityName(slug) : (company.location || "").trim();
  const industry = (company.industry || "").trim();
  const titles = [...new Set(jobTitles.map((t) => t.trim()).filter(Boolean))].slice(0, 3);

  const title = sq
    ? `Punë te ${name}${city ? `, ${city}` : ""}: Vende të Lira | Jobs.al`
    : `${name} Jobs & Careers${city ? ` in ${city}` : ""} | Jobs.al`;

  const hiring = titles.length
    ? sq ? `Pozicione të hapura te ${name}: ${titles.join(", ")}.` : `Open positions at ${name}: ${titles.join(", ")}.`
    : sq ? `Mundësi punësimi dhe karriere te ${name}.` : `Jobs and careers at ${name}.`;
  const facts = [industry, city].filter(Boolean).join(", ");
  const about = plain(company.description);
  const description = clip(
    [hiring, facts && `${facts}.`, about || (sq ? "Shikoni profilin dhe apliko online në Jobs.al." : "See the company profile and apply online on Jobs.al.")]
      .filter(Boolean)
      .join(" "),
  );

  const keywords = [
    name, `${name} jobs`, `${name} careers`, `punë ${name}`, `vende pune ${name}`,
    ...(city ? [`jobs in ${city}`, `punë në ${city}`] : []),
    ...(industry ? [`${industry} jobs`] : []),
    ...titles,
  ].join(", ");

  return { title, description, keywords, city };
}

/** Starter text for a new company. The database stores the Albanian one (see the set_company_default_description trigger). */
export function defaultCompanyDescription(name: string, lang: "sq" | "en") {
  const n = name.trim();
  return lang === "sq"
    ? `${n} publikon vende pune dhe mundësi karriere në Jobs.al. Shikoni punët te ${n}, njihuni me kompaninë dhe aplikoni online.`
    : `${n} shares job openings and career opportunities on Jobs.al. Explore ${n} jobs, get to know the company and apply online.`;
}
