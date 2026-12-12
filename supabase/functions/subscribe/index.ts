// Public job-alert / newsletter subscribe, confirm, and unsubscribe. Double opt-in:
// a new signup is stored "pending" and only goes live once the visitor clicks the
// confirmation link emailed to them.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2.119.0/cors";
import { z } from "npm:zod@3";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

const SubscribeBody = z.object({
  email: z.string().trim().email(),
  field: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  language: z.enum(["sq", "en"]).default("sq"),
  source: z.string().trim().max(50).default("job_alert"),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const siteUrl = Deno.env.get("SITE_URL") || "https://jobs.al";

  const sendEmail = (to: string, templateSlug: string, data: Record<string, string>) =>
    admin.functions.invoke("send-email", {
      body: { to, templateSlug, data },
      headers: { Authorization: `Bearer ${serviceRoleKey}` },
    });

  try {
    const reqUrl = new URL(req.url);
    // The site pages send { action, token } as JSON; email links and the one-click
    // List-Unsubscribe POST put them in the query string.
    const body = req.method === "POST" ? await req.clone().json().catch(() => ({})) : {};
    const action = reqUrl.searchParams.get("action") || body?.action;

    if (req.method === "GET" || action === "confirm" || action === "unsubscribe") {
      const token = reqUrl.searchParams.get("token") || (typeof body?.token === "string" ? body.token : null);
      if (!token) return json({ error: "Missing token" }, 400);
      if (!/^[0-9a-f-]{36}$/i.test(token)) return json({ ok: true, found: false });

      if (action === "unsubscribe") {
        const { data, error } = await admin
          .from("email_subscribers")
          .update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() })
          .eq("unsubscribe_token", token)
          .select("id")
          .maybeSingle();
        if (error) throw error;
        return json({ ok: true, found: !!data });
      }

      // default GET action: confirm
      const { data, error } = await admin
        .from("email_subscribers")
        .update({ status: "confirmed", confirmed_at: new Date().toISOString() })
        .eq("confirm_token", token)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      if (error) throw error;
      return json({ ok: true, found: !!data });
    }

    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const parsed = SubscribeBody.safeParse(await req.json());
    if (!parsed.success) return json({ error: "A valid email is required" }, 400);
    const { email, field, city, language, source } = parsed.data;

    const { data: existing } = await admin
      .from("email_subscribers")
      .select("id, status, confirm_token")
      .ilike("email", email)
      .maybeSingle();

    let confirmToken = existing?.confirm_token as string | undefined;
    if (existing) {
      if (existing.status === "confirmed") return json({ ok: true, already: true });
      // re-subscribing after unsubscribing, or re-sending a pending confirmation
      const { data: updated, error } = await admin
        .from("email_subscribers")
        .update({ status: "pending", field, city, language, source })
        .eq("id", existing.id)
        .select("confirm_token")
        .single();
      if (error) throw error;
      confirmToken = updated.confirm_token;
    } else {
      const { data: inserted, error } = await admin
        .from("email_subscribers")
        .insert({ email, field, city, language, source })
        .select("confirm_token")
        .single();
      if (error) throw error;
      confirmToken = inserted.confirm_token;
    }

    const confirmUrl = `${siteUrl}${language === "en" ? "/en" : ""}/subscribe/confirm?token=${confirmToken}`;
    await sendEmail(email, "subscribe-confirm", { confirmUrl, language });

    return json({ ok: true });
  } catch (err) {
    console.error("subscribe error", err);
    return json({ error: "Something went wrong" }, 500);
  }
});
