// One-off rollout (see viewed_email_rollout): tells candidates their application was viewed.
// Works backwards in time: each run takes the newest applications not yet emailed and sends
// everything from that point back 7 days, then the next run continues further back.
// Only companies listed in viewed_email_rollout, and only applications made before they were added.
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireInternal } from "../_shared/auth.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const WINDOW_DAYS = 7;

Deno.serve(async (req) => {
  const auth = await requireInternal(req, "viewed-email-rollout");
  if (!auth.ok) return auth.response;

  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data: rollout } = await db.from("viewed_email_rollout").select("company_id, applied_before");
  if (!rollout?.length) return json({ done: true });
  const cutoff = new Map(rollout.map((r) => [r.company_id, r.applied_before]));

  const { data: apps, error } = await db.from("applications")
    .select("id, applicant_id, created_at, viewed_at, jobs!inner(title, location, company_id, companies(name))")
    .in("jobs.company_id", [...cutoff.keys()])
    .order("created_at", { ascending: false });
  if (error) return json({ error: error.message }, 500);

  const { data: logs } = await db.from("email_logs").select("metadata").eq("template_slug", "application-viewed");
  const done = new Set((logs ?? []).map((l) => l.metadata?.delivery_key));

  // deno-lint-ignore no-explicit-any
  const pending = (apps ?? []).filter((a: any) =>
    a.created_at <= cutoff.get(a.jobs.company_id) && !done.has(`application-viewed:${a.id}`));
  if (!pending.length) return json({ done: true });

  const newest = new Date(pending[0].created_at).getTime();
  const from = newest - WINDOW_DAYS * 86400_000;
  const batch = pending.filter((a) => new Date(a.created_at).getTime() > from);

  let sent = 0;
  for (const app of batch) {
    // deno-lint-ignore no-explicit-any
    const job = (app as any).jobs;
    if (!app.viewed_at) await db.from("applications").update({ viewed_at: new Date().toISOString() }).eq("id", app.id).is("viewed_at", null);

    const { data: person } = await db.from("profiles").select("full_name, email").eq("id", app.applicant_id).maybeSingle();
    if (!person?.email) continue;

    const { data: confirmation } = await db.from("email_logs").select("metadata")
      .eq("template_slug", "application-confirmation").eq("metadata->>delivery_key", `application:${app.id}`).limit(1);
    const language = confirmation?.[0]?.metadata?.language === "en" ? "en" : "sq";

    const r = await fetch(`${url}/functions/v1/send-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        to: person.email, templateSlug: "application-viewed", userId: app.applicant_id,
        data: {
          delivery_key: `application-viewed:${app.id}`, language, name: person.full_name || "",
          jobTitle: job.title || "", company: job.companies?.name?.trim() || "", location: job.location || "",
        },
      }),
    });
    if (r.ok) sent++; else console.error("send failed", app.id, await r.text());
    await new Promise((res) => setTimeout(res, 600)); // stay under the mail provider's rate limit
  }

  return json({
    from: new Date(from).toISOString().slice(0, 10), to: new Date(newest).toISOString().slice(0, 10),
    batch: batch.length, sent, remaining: pending.length - batch.length,
  });
});
