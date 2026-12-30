// Shared Jobs.al email layout (Dec 2026 redesign, see the Email boards in the
// "Jobs.al Redesign" Claude Design canvas): one rounded card with a dark kilim
// header, an eyebrow label, the content, a Tirana skyline and a dark footer.
// Table-based with inline styles, so it renders in Gmail, Outlook and Apple Mail.
// Images are served from the site (public/email/*.png); every image has a
// background colour and alt text, so the email still reads when images are off.

export const EMAIL_ASSETS = "https://jobs.al/email";
export const EMAIL_LOGO_URL = `${EMAIL_ASSETS}/header.png`;

// Social links come from Admin > Settings (admin_settings keys social_*), never from code.
// wrapEmail leaves SOCIAL_SLOT in the footer and templates use FACEBOOK_URL_TOKEN inside
// FB_BOX_START/FB_BOX_END; withSocialLinks() fills them in just before an email is sent.
export const SOCIAL_SLOT = "<!--jobs-al-social-->";
export const FACEBOOK_URL_TOKEN = "__JOBSAL_FACEBOOK_URL__";
export const FB_BOX_START = "<!--jobs-al-fb-box-->";
export const FB_BOX_END = "<!--/jobs-al-fb-box-->";
const SOCIAL_ORDER: [string, string, string][] = [
  ["social_facebook", "facebook", "Facebook"],
  ["social_instagram", "instagram", "Instagram"],
  ["social_linkedin", "linkedin", "LinkedIn"],
  ["social_twitter", "x", "X"],
  ["social_youtube", "youtube", "YouTube"],
  ["social_tiktok", "tiktok", "TikTok"],
];
let socialCache: { at: number; links: Record<string, string> } | null = null;

function safeUrl(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
}

/** Reads the saved social links (cached for 5 minutes per function instance). */
export async function loadSocialLinks(): Promise<Record<string, string>> {
  if (socialCache && Date.now() - socialCache.at < 5 * 60_000) return socialCache.links;
  // deno-lint-ignore no-explicit-any
  const env = (globalThis as any).Deno?.env;
  const url = env?.get("SUPABASE_URL");
  const key = env?.get("SUPABASE_SERVICE_ROLE_KEY");
  const links: Record<string, string> = {};
  if (url && key) {
    try {
      const r = await fetch(`${url}/rest/v1/admin_settings?select=key,value&key=like.social_*`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      if (r.ok) {
        for (const row of await r.json() as { key: string; value: unknown }[]) {
          const v = safeUrl(row.value);
          if (v) links[row.key] = v;
        }
      }
    } catch (e) {
      console.error("Could not load social links", e);
    }
  }
  socialCache = { at: Date.now(), links };
  return links;
}

/**
 * Facebook links in emails go through jobs.al/go/facebook, which counts the click
 * (Admin > Analytics) and then opens the saved Facebook page.
 * `email` names the template, so clicks can be split by email.
 */
export function trackedFacebookUrl(placement: "footer" | "fb_box", email?: string): string {
  const e = email ? `&e=${encodeURIComponent(email.replace(/[^\w.-]/g, "").slice(0, 80))}` : "";
  return `https://jobs.al/go/facebook?src=email&p=${placement}${e}`;
}

/** Fills the footer icons and the Facebook box from the saved social links. Unset links are left out. */
export async function withSocialLinks(html: string, email?: string): Promise<string> {
  return fillSocialLinks(html, await loadSocialLinks(), email);
}

/** Same as withSocialLinks, with the links passed in (used for admin previews in the browser). */
export function fillSocialLinks(html: string, links: Record<string, string>, email?: string): string {
  const icons = SOCIAL_ORDER.filter(([k]) => safeUrl(links[k])).map(([k, img, label]) =>
    `<td style="padding:0 5px;"><a href="${attr(k === "social_facebook" ? trackedFacebookUrl("footer", email) : links[k])}" style="text-decoration:none;"><img src="${EMAIL_ASSETS}/${img}.png" width="32" height="32" alt="${label}" style="display:block;width:32px;height:32px;border:0;border-radius:16px;background:#FFFFFF;"></a></td>`
  ).join("");
  let out = html.split(SOCIAL_SLOT).join(icons
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 18px;"><tr>${icons}</tr></table>`
    : "");
  const fb = safeUrl(links.social_facebook);
  if (fb) {
    out = out.split(FACEBOOK_URL_TOKEN).join(attr(trackedFacebookUrl("fb_box", email))).split(FB_BOX_START).join("").split(FB_BOX_END).join("");
  } else {
    out = out.replace(new RegExp(`${FB_BOX_START}[\\s\\S]*?${FB_BOX_END}`, "g"), "");
  }
  return out;
}

const RED = "#CF1F2A";
const RED_TINT = "#FCEDEE";
const INK = "#16181D";
const BODY = "#33373F";
const MUTED = "#6B7079";
const LINE = "#E6E4E0";
const PAPER = "#F7F6F3";
const PAGE = "#EFEDE8";
const FONT = "'Instrument Sans','Helvetica Neue',Helvetica,Arial,sans-serif";
const DISPLAY = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif";

/** Replaced by send-email with the label for the template (see EYEBROWS). */
export const EYEBROW_SLOT = "<!--jobs-al-eyebrow-->";

export interface EmailBanner {
  imageUrl: string; // 1120x320 image, shown at 560x160
  href: string;
  alt: string;
}

export interface WrapOptions {
  preheader?: string;
  unsubscribeUrl?: string;
  banner?: EmailBanner;
  signOff?: boolean;
  /** Chrome language (sign-off and footer). Defaults to Albanian. */
  lang?: "sq" | "en";
  /** Small label above the headline, e.g. "Weekly jobs". */
  eyebrow?: string;
}

const attr = (v: string) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** The eyebrow row: red pill label on the left, date on the right. */
export function eyebrowRow(label: string, lang: "sq" | "en" = "sq"): string {
  if (!label) return "";
  const date = new Date().toLocaleDateString(lang === "en" ? "en-GB" : "sq-AL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Tirane" });
  return `<tr><td class="jx-pad" style="padding:30px 40px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td><span style="display:inline-block;background:${RED_TINT};color:${RED};font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;padding:6px 12px;border-radius:999px;">${label}</span></td>
<td align="right" style="font-family:${FONT};font-size:12px;color:${MUTED};">${date}</td>
</tr></table></td></tr>`;
}

export function wrapEmail(content: string, opts: WrapOptions = {}): string {
  const { preheader = "", unsubscribeUrl = "mailto:info@jobs.al?subject=Unsubscribe", banner, signOff = true, lang = "sq", eyebrow } = opts;
  const en = lang === "en";
  const year = new Date().getFullYear();
  return `<!doctype html><html lang="${en ? "en" : "sq"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>Jobs.al</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&amp;family=Instrument+Sans:wght@400;600;700&amp;display=swap" rel="stylesheet">
<style>
@media (max-width:620px){.jx-outer{padding:0!important}.jx-card{border-radius:0!important}.jx-pad{padding-left:22px!important;padding-right:22px!important}.jx-h1{font-size:26px!important}.jx-hide{display:none!important}}
a{color:${RED};}
</style></head>
<body style="margin:0;padding:0;background:${PAGE};font-family:${FONT};color:${INK};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${attr(preheader)}&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE};"><tr><td class="jx-outer" align="center" style="padding:32px 12px;">
<table role="presentation" class="jx-card" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:20px;overflow:hidden;">
<tr><td style="background:${INK};"><a href="https://jobs.al" style="text-decoration:none;color:#FFFFFF;"><img src="${EMAIL_ASSETS}/header.png" width="600" alt="jobs.al" style="display:block;width:100%;max-width:600px;height:auto;border:0;background:${INK};color:#FFFFFF;font-family:${DISPLAY};font-size:30px;font-weight:800;line-height:132px;text-indent:36px;"></a></td></tr>
${eyebrow ? eyebrowRow(eyebrow, lang) : EYEBROW_SLOT}
<tr><td class="jx-pad" style="padding:22px 40px 36px;font-size:16px;line-height:1.65;font-family:${FONT};color:${BODY};">
${content}
${banner ? bannerBlock(banner) : ""}
${signOff ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0 0;border-top:1px solid ${LINE};"><tr>
<td valign="top" style="width:26px;padding-top:20px;"><img src="${EMAIL_ASSETS}/diamond.png" width="14" height="14" alt="" style="display:block;border:0;"></td>
<td style="padding-top:18px;font-size:15px;line-height:1.55;color:${BODY};font-family:${FONT};">${en ? "Best regards," : "Me respekt,"}<br><b style="color:${INK};">${en ? "The Jobs.al team" : "Ekipi i Jobs.al"}</b></td>
</tr></table>` : ""}
</td></tr>
<tr><td style="background:${PAPER};padding:18px 0 0;line-height:0;font-size:0;"><img src="${EMAIL_ASSETS}/skyline.png" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>
<tr><td class="jx-pad" align="center" style="background:${INK};padding:30px 40px 32px;font-family:${FONT};">
<div style="font-family:${DISPLAY};font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#FFFFFF;">jobs<span style="color:#FF4B55;">.al</span></div>
<div style="margin:6px 0 18px;font-size:13px;color:#A9ADB5;">${en ? "Jobs in Albania, for people who live here and people who want to." : "Punë në Shqipëri, për ata që jetojnë këtu dhe ata që duan të vijnë."}</div>
${SOCIAL_SLOT}
<div style="font-size:13px;line-height:1.9;color:#A9ADB5;"><a href="https://jobs.al${en ? "/en" : ""}/jobs" style="color:#FFFFFF;text-decoration:none;">${en ? "Jobs" : "Punë"}</a> &nbsp;·&nbsp; <a href="https://jobs.al${en ? "/en" : ""}/companies" style="color:#FFFFFF;text-decoration:none;">${en ? "Companies" : "Kompani"}</a> &nbsp;·&nbsp; <a href="https://jobs.al${en ? "/en" : ""}/ai-resume-builder" style="color:#FFFFFF;text-decoration:none;">${en ? "CV builder" : "Krijo CV"}</a> &nbsp;·&nbsp; <a href="mailto:info@jobs.al" style="color:#FFFFFF;text-decoration:none;">info@jobs.al</a></div>
<div style="margin-top:14px;padding-top:14px;border-top:1px solid #2A2D34;font-size:12px;line-height:1.7;color:#7D828C;">© ${year} Jobs.al · <a href="${attr(unsubscribeUrl)}" style="color:#A9ADB5;">${en ? "Unsubscribe" : "Çregjistrohu nga emailet"}</a></div>
</td></tr>
</table>
</td></tr></table></body></html>`;
}

/** Rounded marketing banner (image + link). Outlook desktop shows square corners. */
export function bannerBlock(b: EmailBanner): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 4px;"><tr><td align="center">
<a href="${attr(b.href)}" style="text-decoration:none;"><img src="${attr(b.imageUrl)}" width="536" alt="${attr(b.alt)}" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:12px;"></a>
</td></tr></table>`;
}

export function h1(title: string, subtitle?: string): string {
  return `<h1 class="jx-h1" style="margin:0 0 ${subtitle ? 8 : 18}px;font-family:${DISPLAY};font-size:30px;line-height:1.15;font-weight:800;letter-spacing:-0.6px;color:${INK};">${title}</h1>` +
    (subtitle ? `<p style="margin:0 0 22px;font-size:16px;line-height:1.5;color:${MUTED};">${subtitle}</p>` : "");
}

export function p(text: string, muted = false): string {
  return `<p style="margin:0 0 16px;font-size:${muted ? 14 : 16}px;line-height:${muted ? 1.6 : 1.65};color:${muted ? MUTED : BODY};">${text}</p>`;
}

/** Key/value table. Rows with an empty value are skipped. */
export function details(rows: [string, string | undefined | null][]): string {
  const shown = rows.filter(([, v]) => v !== undefined && v !== null && String(v) !== "");
  if (!shown.length) return "";
  const n = shown.length;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};border-radius:14px;font-size:15px;margin:8px 0 18px;">` +
    shown.map(([l, v], i) => {
      const b = i === n - 1 ? "" : `border-bottom:1px solid ${LINE};`;
      return `<tr><td style="padding:14px 18px;color:${MUTED};${b}">${l}</td><td align="right" style="padding:14px 18px;font-weight:700;color:${INK};${b}">${v}</td></tr>`;
    }).join("") + `</table>`;
}

export function button(text: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 10px;"><tr><td style="border-radius:12px;background:${RED};"><a href="${attr(url)}" style="display:inline-block;padding:16px 30px;font-family:${FONT};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">${text} &rarr;</a></td></tr></table>`;
}

/** Secondary action shown as an outlined button. */
export function button2(text: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 10px;"><tr><td style="border-radius:12px;border:1.5px solid ${INK};"><a href="${attr(url)}" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:15px;font-weight:700;color:${INK};text-decoration:none;border-radius:12px;">${text}</a></td></tr></table>`;
}

/** Numbered steps or feature list. */
export function steps(items: [string, string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 14px;">` +
    items.map(([t, d], i) =>
      `<tr><td valign="top" style="width:46px;padding:10px 0;"><div style="width:32px;height:32px;border-radius:10px;background:${RED_TINT};color:${RED};font-family:${DISPLAY};font-size:15px;font-weight:800;text-align:center;line-height:32px;">${i + 1}</div></td>` +
      `<td style="padding:10px 0;font-size:16px;line-height:1.5;color:${INK};"><b>${t}</b>${d ? `<br><span style="color:${MUTED};font-size:14px;">${d}</span>` : ""}</td></tr>`
    ).join("") + `</table>`;
}

/** Simple bullet list with small kilim diamonds. */
export function bullets(items: string[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">` +
    items.map((t) => `<tr><td valign="top" style="width:24px;padding:8px 0 0;"><img src="${EMAIL_ASSETS}/diamond.png" width="10" height="10" alt="" style="display:block;border:0;"></td><td style="padding:4px 0;font-size:16px;line-height:1.55;color:${BODY};">${t}</td></tr>`).join("") +
    `</table>`;
}

/** Highlighted note box. tone: info (paper), warn (amber), alert (red). */
export function note(html: string, tone: "info" | "warn" | "alert" = "info"): string {
  const c = tone === "warn" ? ["#FFF6E5", "#E9A23B", "#6E4A00"] : tone === "alert" ? [RED_TINT, RED, "#8E1219"] : [PAPER, INK, BODY];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;"><tr><td style="background:${c[0]};border-left:4px solid ${c[1]};border-radius:12px;padding:16px 18px;font-size:15px;line-height:1.6;color:${c[2]};">${html}</td></tr></table>`;
}

const TILE_COLORS = [["#EAF1FB", "#1D4F91"], ["#FCEDEE", "#A8141F"], ["#FFF3DF", "#8A5300"], ["#E9F6EE", "#1F6B3E"], ["#EEF0F3", "#4A4F59"], ["#F3ECFA", "#5B2E8A"]];
export function initialsTile(name: string, size = 44): string {
  const clean = (name || "J").replace(/&[a-z#0-9]+;/gi, "");
  let h = 0;
  for (let i = 0; i < clean.length; i++) h = (h * 31 + clean.charCodeAt(i)) >>> 0;
  const [bg, fg] = TILE_COLORS[h % TILE_COLORS.length];
  const ini = clean.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "J";
  return `<div style="width:${size}px;height:${size}px;border-radius:12px;background:${bg};color:${fg};font-family:${DISPLAY};font-size:${Math.round(size * 0.34)}px;font-weight:800;text-align:center;line-height:${size}px;">${ini}</div>`;
}

/** Job card: initials tile, title, company, meta line, optional link and extra line. */
export function jobCard(o: { title: string; company?: string; meta?: string; linkText?: string; linkUrl?: string; extra?: string }): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:1px solid ${LINE};border-radius:16px;"><tr>` +
    `<td valign="top" style="width:60px;padding:16px 0 16px 16px;">${initialsTile(o.company || o.title)}</td>` +
    `<td style="padding:16px;font-family:${FONT};">` +
    `<div style="font-size:17px;font-weight:700;color:${INK};line-height:1.3;">${o.title}</div>` +
    (o.company ? `<div style="font-size:14px;color:${INK};font-weight:600;margin-top:2px;">${o.company}</div>` : "") +
    (o.meta ? `<div style="font-size:13px;color:${MUTED};margin-top:2px;">${o.meta}</div>` : "") +
    (o.extra ? `<div style="margin-top:10px;">${o.extra}</div>` : "") +
    (o.linkUrl ? `<div style="margin-top:10px;"><a href="${attr(o.linkUrl)}" style="color:${RED};font-size:14px;font-weight:700;text-decoration:none;">${o.linkText || "Shiko detajet"} &rarr;</a></div>` : "") +
    `</td></tr></table>`;
}

/** Small coloured status pill. */
export function badge(text: string, bg = PAPER, color = BODY): string {
  return `<span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${bg};color:${color};font-size:13px;font-weight:700;">${text}</span>`;
}

/** Row of up to 3 big numbers (for reports). */
export function stats(items: [string, string][]): string {
  const w = Math.floor(100 / items.length);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;"><tr>` +
    items.map(([v, l]) => `<td width="${w}%" style="padding:4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:${PAPER};border-radius:14px;padding:18px 8px;"><div style="font-family:${DISPLAY};font-size:28px;font-weight:800;color:${INK};letter-spacing:-0.5px;">${v}</div><div style="font-size:12px;color:${MUTED};margin-top:2px;">${l}</div></td></tr></table></td>`).join("") +
    `</tr></table>`;
}

export const link = (text: string, url: string) => `<a href="${attr(url)}" style="color:${RED};font-weight:600;">${text}</a>`;

/** DD.MM.YYYY from a Date or ISO string; returns the input if it cannot be parsed. */
export function fmtDate(v?: string | Date | null): string {
  if (!v) return "";
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}
