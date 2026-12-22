import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2.119.0/cors";
import { z } from "npm:zod@3";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

// language: the site language the candidate applied in, used for their confirmation email.
const Body = z.object({ applicationId: z.string().uuid(), language: z.enum(["sq", "en"]).optional() });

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

    const admin = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: { user }, error: userError } = await admin.auth.getUser(authorization.slice(7));
    if (userError || !user) return json({ error: "Invalid or expired session" }, 401);

    const { data: application, error: applicationError } = await admin
      .from("applications")
      .select("id, job_id, applicant_id, created_at, jobs(title, location)")
      .eq("id", parsed.data.applicationId)
      .eq("applicant_id", user.id)
      .maybeSingle();
    if (applicationError) throw applicationError;
    if (!application) return json({ error: "Application not found" }, 404);

    const deliveryKey = `application:${application.id}`;
    const alreadySent = async (slug: string) => {
      const { data } = await admin.from("email_logs").select("id")
        .eq("template_slug", slug).eq("metadata->>delivery_key", deliveryKey).limit(1);
      return !!data?.length;
    };
    const sendEmail = (to: string, templateSlug: string, userId: string | null, data: Record<string, string>) =>
      fetch(`${url}/functions/v1/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
        body: JSON.stringify({ to, templateSlug, userId, data: { delivery_key: deliveryKey, ...data } }),
      });

    const [{ data: contact, error: contactError }, { data: applicant }, { count: totalApplications }] = await Promise.all([
      admin.rpc("get_job_employer_contact", { _job_id: application.job_id }),
      admin.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle(),
      admin.from("applications").select("id", { count: "exact", head: true }).eq("job_id", application.job_id),
    ]);
    if (contactError) throw contactError;
    const employer = Array.isArray(contact) ? contact[0] : contact;
    const jobTitle = employer?.job_title || application.jobs?.title || "";
    const companyName = employer?.company_name || "";

    // The candidate gets a confirmation naming the job and company they applied to.
    if (applicant?.email && !(await alreadySent("application-confirmation"))) {
      const confirm = await sendEmail(applicant.email, "application-confirmation", user.id, {
        name: applicant.full_name || "",
        jobTitle,
        company: companyName,
        location: application.jobs?.location || "",
        language: parsed.data.language || "sq",
      });
      if (!confirm.ok) console.error("Candidate confirmation could not be sent", await confirm.text());
    }

    if (!employer?.employer_email || await alreadySent("new-applicant")) return json({ success: true, notified: false });

    const response = await sendEmail(employer.employer_email, "new-applicant", employer.owner_id, {
          employerName: employer.employer_name || "",
          jobTitle,
          companyName,
          location: application.jobs?.location || "",
          applicantName: applicant?.full_name || "Kandidat",
          applicantEmail: applicant?.email || "",
          jobId: application.job_id,
          appliedDate: (() => { const d = new Date(application.created_at); return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`; })(),
          // Everyone who has applied to this job so far, this applicant included (one application per person).
          totalApplications: String(totalApplications || 1),
    });
    if (!response.ok) return json({ error: "Notification could not be sent" }, 502);
    return json({ success: true, notified: true });
  } catch (error) {
    console.error("New applicant notification failed", error);
    return json({ error: "Notification could not be sent" }, 500);
  }
});
