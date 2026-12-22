// Called when an employer opens an application in the ATS.
// The first time someone from the hiring company opens it, viewed_at is set and the
// candidate gets an "application viewed" email (once per application).
// Admins looking at applications from the admin pages do not trigger it.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2.119.0/cors";
import { z } from "npm:zod@3";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

const Body = z.object({ applicationId: z.string().uuid() });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: "A valid application is required" }, 400);

    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);

    const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: { user }, error: userError } = await admin.auth.getUser(authorization.slice(7));
    if (userError || !user) return json({ error: "Invalid or expired session" }, 401);

    const { data: app, error: appError } = await admin
      .from("applications")
      .select("id, applicant_id, viewed_at, jobs(id, title, location, posted_by, company_id, companies(name, owner_id))")
      .eq("id", parsed.data.applicationId)
      .maybeSingle();
    if (appError) throw appError;
    // deno-lint-ignore no-explicit-any
    const job = (app as any)?.jobs;
    if (!app || !job) return json({ error: "Application not found" }, 404);

    // Only people from the hiring side count as the employer viewing it.
    let isEmployer = job.posted_by === user.id || job.companies?.owner_id === user.id;
    if (!isEmployer && job.company_id) {
      const { data: member } = await admin.rpc("is_company_member", { _company_id: job.company_id, _user_id: user.id });
      isEmployer = member === true;
    }
    if (!isEmployer) return json({ error: "Not allowed" }, 403);
    if (app.applicant_id === user.id) return json({ success: true, notified: false });

    // First view only: set viewed_at if it is still empty.
    if (!app.viewed_at) {
      await admin.from("applications").update({ viewed_at: new Date().toISOString() }).eq("id", app.id).is("viewed_at", null);
    }

    const deliveryKey = `application-viewed:${app.id}`;
    const { data: sent } = await admin.from("email_logs").select("id")
      .eq("template_slug", "application-viewed").eq("metadata->>delivery_key", deliveryKey).limit(1);
    if (sent?.length) return json({ success: true, notified: false });

    const { data: candidate } = await admin.from("profiles").select("full_name, email").eq("id", app.applicant_id).maybeSingle();
    if (!candidate?.email) return json({ success: true, notified: false });

    // Same language as the confirmation they got when they applied.
    const { data: confirmation } = await admin.from("email_logs").select("metadata")
      .eq("template_slug", "application-confirmation").eq("metadata->>delivery_key", `application:${app.id}`)
      .order("created_at", { ascending: false }).limit(1);
    const language = confirmation?.[0]?.metadata?.language === "en" ? "en" : "sq";

    const response = await fetch(`${url}/functions/v1/send-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
      body: JSON.stringify({
        to: candidate.email,
        templateSlug: "application-viewed",
        userId: app.applicant_id,
        data: {
          delivery_key: deliveryKey,
          language,
          name: candidate.full_name || "",
          jobTitle: job.title || "",
          company: job.companies?.name || "",
          location: job.location || "",
        },
      }),
    });
    if (!response.ok) return json({ error: "Notification could not be sent" }, 502);
    return json({ success: true, notified: true });
  } catch (error) {
    console.error("Application viewed notification failed", error);
    return json({ error: "Notification could not be sent" }, 500);
  }
});
