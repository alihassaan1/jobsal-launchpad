// One-off daily rollout (see viewed_email_rollout): each run takes the next company,
// marks its applications as viewed and sends each candidate the "application viewed" email.
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireInternal } from "../_shared/auth.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const auth = await requireInternal(req, "viewed-email-rollout");
  if (!auth.ok) return auth.response;

  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data: next } = await db.from("viewed_email_rollout").select("company_id, applied_before")
    .is("sent_at", null).order("position").limit(1).maybeSingle();
  if (!next) return json({ done: true });

  const { data: company } = await db.from("companies").select("name").eq("id", next.company_id).maybeSingle();
  const { data: apps, error } = await db.from("applications")
    .select("id, applicant_id, viewed_at, jobs!inner(title, location, company_id)")
    .eq("jobs.company_id", next.company_id)
    .lte("created_at", next.applied_before);
  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  for (const app of apps ?? []) {
    // deno-lint-ignore no-explicit-any
    const job = (app as any).jobs;
    if (!app.viewed_at) await db.from("applications").update({ viewed_at: new Date().toISOString() }).eq("id", app.id).is("viewed_at", null);

    const deliveryKey = `application-viewed:${app.id}`;
    const { data: already } = await db.from("email_logs").select("id")
      .eq("template_slug", "application-viewed").eq("metadata->>delivery_key", deliveryKey).limit(1);
    if (already?.length) continue;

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
        data: { delivery_key: deliveryKey, language, name: person.full_name || "", jobTitle: job.title || "", company: company?.name?.trim() || "", location: job.location || "" },
      }),
    });
    if (r.ok) sent++; else console.error("send failed", app.id, await r.text());
    await new Promise((res) => setTimeout(res, 600)); // stay under the mail provider's rate limit
  }

  await db.from("viewed_email_rollout").update({ sent_at: new Date().toISOString(), emails_sent: sent }).eq("company_id", next.company_id);
  return json({ company: company?.name, applications: apps?.length ?? 0, sent });
});
