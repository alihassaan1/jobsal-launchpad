// Where banners can appear on the site, with the image size each slot is designed for.
export type BannerPlacement = "home_top" | "jobs_list" | "job_detail_sidebar" | "blog_post";

export const BANNER_PLACEMENTS: {
  value: BannerPlacement;
  label: string;
  where: string;
  size: string;
  embedHeight: number;
}[] = [
  { value: "home_top", label: "Homepage", where: "Under the search box on the homepage", size: "1200 × 250 px", embedHeight: 250 },
  { value: "jobs_list", label: "Jobs list", where: "Between jobs on the jobs page, after the 5th job", size: "1200 × 250 px", embedHeight: 250 },
  { value: "job_detail_sidebar", label: "Job page sidebar", where: "Right-hand column on every job page", size: "300 × 250 px (upload 600 × 500 for sharp screens)", embedHeight: 250 },
  { value: "blog_post", label: "Blog articles", where: "Inside every blog article, after the opening", size: "1200 × 300 px", embedHeight: 300 },
];

export const placementInfo = (p: string) => BANNER_PLACEMENTS.find((x) => x.value === p);

export interface SiteBanner {
  id: string;
  name: string;
  kind: "image" | "embed";
  placement: BannerPlacement;
  image_url: string | null;
  mobile_image_url: string | null;
  link_url: string | null;
  alt_text: string | null;
  embed_code: string | null;
  embed_height: number | null;
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  show_sponsored_label: boolean;
  impressions: number;
  clicks: number;
  created_at: string;
  updated_at: string;
}

/** The highest-priority banners win; banners with the same priority take turns at random. */
export function pickBanner<T extends { priority: number }>(banners: T[]): T | null {
  if (!banners.length) return null;
  const top = Math.max(...banners.map((b) => b.priority));
  const tied = banners.filter((b) => b.priority === top);
  return tied[Math.floor(Math.random() * tied.length)];
}

/** Wraps affiliate widget code in a minimal page for a sandboxed iframe. Links open in a new tab. */
export function embedDocument(code: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}body{display:flex;justify-content:center;align-items:center;min-height:100vh}img{max-width:100%;height:auto}</style></head><body>${code}</body></html>`;
}
