// Weekly job-alert email for confirmed public subscribers (email_subscribers).
// Runs from cron on Monday mornings. Each run sends to up to BATCH subscribers
// who have not had this week's email yet, so repeated runs finish the list and
// never send twice (delivery key per subscriber per week, checked in email_logs).
// Subscribers with no matching jobs this week get no email.
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireInternal } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const BATCH = 150;
const MAX_JOBS = 8;
const SEND_GAP_MS = 550; // stay under Resend's per-second rate limit

type Job = {
  id: string; title: string; slug: string; location: string | null; job_type: string | null; category: string | null;
  is_remote: boolean | null; is_featured: boolean | null; created_at: string;
  salary_min: number | null; salary_max: number | null; salary_currency: string | null; is_salary_visible: boolean | null;
  companies: { name: string | null } | null;
};
type Subscriber = { id: string; email: string; field: string | null; city: string | null; language: string; unsubscribe_token: string };

const STOP = new Set(["and", "the", "all", "fields", "dhe", "të", "gjitha", "fushat"]);
const SYNONYMS: Record<string, string[]> = {
  technology: ["tech", "software", "telecom", "developer"],
  hospitality: ["horeka", "hotel", "tourism"],
  tourism: ["hospitality", "horeka", "hotel"],
  sales: ["retail"],
  retail: ["sales"],
  finance: ["accounting", "banking", "audit"],
  accounting: ["finance", "audit"],
  marketing: ["media", "communications"],
};

/** Keywords for a subscriber's field; empty means "all fields". */
export function fieldKeywords(field: string | null): string[] {
  if (!field || /^(all\b|të gjitha)/i.test(field.trim())) return [];
  const words = field.toLowerCase().split(/[^a-zà-ÿëç]+/i).filter((w) => w.length >= 3 && !STOP.has(w));
  return [...new Set(words.flatMap((w) => [w, ...(SYNONYMS[w] || [])]))];
}

export function matches(job: Job, keywords: string[], city: string | null): boolean {
  if (keywords.length) {
    const hay = `${job.category || ""} ${job.title || ""}`.toLowerCase();
    if (!keywords.some((k) => hay.includes(k))) return false;
  }
  if (city && city.trim()) {
    const loc = (job.location || "").toLowerCase();
    const c = city.trim().toLowerCase();
    // Tirana / Tiranë and similar: compare on the first 4 letters as well.
    if (!job.is_remote && !loc.includes(c) && !loc.includes(c.slice(0, 4))) return false;
  }
  return true;
}

const TYPE: Record<string, [string, string]> = {
  full_time: ["Me kohë të plotë", "Full-time"],
  part_time: ["Me kohë të pjesshme", "Part-time"],
  contract: ["Kontratë", "Contract"],
  internship: ["Praktikë", "Internship"],
  freelance: ["Freelance", "Freelance"],
};

function salary(j: Job): string {
  if (!j.is_salary_visible || !j.salary_min) return "";
  const cur = !j.salary_currency || j.salary_currency === "EUR" ? "€" : `${j.salary_currency} `;
  return j.salary_max && j.salary_max !== j.salary_min
    ? `${cur}${j.salary_min.toLocaleString("en-US")}–${j.salary_max.toLocaleString("en-US")}`
    : `${cur}${j.salary_min.toLocaleString("en-US")}`;
}

/** Monday (UTC) of the current week, YYYY-MM-DD. */
function weekKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// Albanian names for the fields offered on the sign-up forms.
const FIELD_SQ: Record<string, string> = {
  technology: "Teknologji",
  "hospitality & tourism": "Mikpritje & turizëm",
  sales: "Shitje",
  "finance & accounting": "Financa & kontabilitet",
  marketing: "Marketing",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const auth = await requireInternal(req, "weekly-job-alerts");
  if (!auth.ok) return auth.response;

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const body = await req.json().catch(() => ({}));
  const dryRun = body?.dryRun === true;
  const onlyEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

  try {
    const week = weekKey();
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    // The public view hides expired and unpublished vacancies.
    const { data: jobRows, error: jobsError } = await admin
      .from("jobs_public")
      .select("id, title, slug, location, job_type, category, is_remote, is_featured, created_at, salary_min, salary_max, salary_currency, is_salary_visible, companies:companies_public(name)")
      .eq("is_active", true)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(300);
    if (jobsError) throw jobsError;
    const jobs = (jobRows || []) as unknown as Job[];

    let subQuery = admin
      .from("email_subscribers")
      .select("id, email, field, city, language, unsubscribe_token")
      .eq("status", "confirmed")
      .order("confirmed_at", { ascending: true })
      .limit(5000);
    if (onlyEmail) subQuery = subQuery.ilike("email", onlyEmail);
    const { data: subRows, error: subError } = await subQuery;
    if (subError) throw subError;
    const subscribers = (subRows || []) as Subscriber[];

    // Who already got this week's email.
    const { data: sentRows } = await admin
      .from("email_logs")
      .select("metadata")
      .eq("template_slug", "weekly-job-alert")
      .gte("sent_at", new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString())
      .like("metadata->>delivery_key", `weekly:%:${week}`)
      .eq("status", "sent")
      .limit(10000);
    const alreadySent = new Set((sentRows || []).map((r: { metadata: { delivery_key?: string } }) => r.metadata?.delivery_key));

    const result = { week, jobsThisWeek: jobs.length, subscribers: subscribers.length, sent: 0, skippedNoMatches: 0, alreadySent: 0, failed: 0, remaining: 0, dryRun };

    for (const sub of subscribers) {
      const deliveryKey = `weekly:${sub.id}:${week}`;
      if (alreadySent.has(deliveryKey)) { result.alreadySent++; continue; }
      if (result.sent + result.failed >= BATCH) { result.remaining++; continue; }

      const keywords = fieldKeywords(sub.field);
      const matched = jobs
        .filter((j) => matches(j, keywords, sub.city))
        .sort((a, b) => Number(!!b.is_featured) - Number(!!a.is_featured) || b.created_at.localeCompare(a.created_at));
      if (!matched.length) { result.skippedNoMatches++; continue; }

      const en = sub.language === "en";
      const site = `https://jobs.al${en ? "/en" : ""}`;
      const payloadJobs = matched.slice(0, MAX_JOBS).map((j) => ({
        title: j.title,
        slug: j.slug,
        company: j.companies?.name || "",
        location: j.location || "",
        type: j.job_type ? (TYPE[j.job_type]?.[en ? 1 : 0] || j.job_type.replace(/_/g, " ")) : "",
        salary: salary(j),
        featured: j.is_featured ? "1" : "",
      }));
      const field = keywords.length ? (en ? (sub.field || "") : (FIELD_SQ[(sub.field || "").toLowerCase()] || sub.field || "")) : "";
      const seeAll = new URL(`${site}/jobs`);
      if (sub.city) seeAll.searchParams.set("location", sub.city);

      if (dryRun) { result.sent++; continue; }

      const response = await fetch(`${url}/functions/v1/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
        body: JSON.stringify({
          to: sub.email,
          templateSlug: "weekly-job-alert",
          data: {
            delivery_key: deliveryKey,
            language: en ? "en" : "sq",
            jobs: JSON.stringify(payloadJobs),
            total: String(matched.length),
            field,
            city: sub.city || "",
            seeAllUrl: seeAll.toString(),
            unsubscribeUrl: `${site}/unsubscribe?token=${sub.unsubscribe_token}`,
            unsubscribeToken: sub.unsubscribe_token,
          },
        }),
      });
      if (response.ok) result.sent++;
      else { result.failed++; console.error("weekly alert send failed", sub.id, response.status); }
      await sleep(SEND_GAP_MS);
    }

    console.log("weekly-job-alerts", result);
    return json({ success: true, ...result });
  } catch (error) {
    console.error("weekly-job-alerts failed", error);
    return json({ error: "Weekly job alerts failed" }, 500);
  }
});
