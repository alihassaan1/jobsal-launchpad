// One clean URL per city and category. Shared by the pages and the sitemap
// generator, so it must stay free of app imports.

export const slugify = (v: string) =>
  v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const CITY_NAMES: Record<string, string> = {
  tirana: "Tirana", durres: "Durrës", shkoder: "Shkodër", vlore: "Vlorë", sarande: "Sarandë", korce: "Korçë",
  bulqize: "Bulqizë", himare: "Himarë", berat: "Berat", elbasan: "Elbasan", fier: "Fier", rinas: "Rinas", remote: "Remote",
};
const CITY_ALIASES: [RegExp, string][] = [
  [/tiran|\bteg\b|\bqtu\b/, "tirana"], [/durr|spitalle/, "durres"],
  ...Object.keys(CITY_NAMES).map((k) => [new RegExp(`\\b${k}`), k] as [RegExp, string]),
];

/** The city page for a free-text job location, or null if it is not an Albanian city. */
export const citySlug = (location?: string | null): string | null => {
  const s = slugify(location || "").replace(/-/g, " ");
  return CITY_ALIASES.find(([re]) => re.test(s))?.[1] ?? null;
};
export const cityName = (slug: string) => CITY_NAMES[slug] ?? slug;

const CATEGORY_ALIASES: Record<string, string> = {
  "finance-accounting": "finance", "finance-banking": "finance", "it-technology": "technology",
  "marketing-pr": "marketing", "retail-sales": "sales",
};
export const categorySlug = (category?: string | null): string | null => {
  const s = slugify(category || "");
  return s ? CATEGORY_ALIASES[s] ?? s : null;
};
export const categoryName = (slug: string) =>
  slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

export const hasCompanyContent = (description: string | null | undefined, openJobs: number) =>
  openJobs > 0 || (description || "").trim().length >= 50;
