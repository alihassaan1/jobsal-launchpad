import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { packageTemplates } from "./packageTemplates.ts";
import { lifecycleTemplates } from "./templates.ts";
import { adminEnglishTemplates, employerTemplates, subscriberTemplates } from "./subscriberTemplates.ts";
import { EYEBROW_SLOT, eyebrowRow, withSocialLinks, wrapEmail } from "../_shared/emailLayout.ts";
import { requireAdmin, requireInternal } from "../_shared/auth.ts";
import { sanitizeEmailData } from "../_shared/emailSecurity.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// All templates share the branded layout in ../_shared/emailLayout.ts.
function getEmailTemplate(templateSlug: string, data: Record<string, string>, toAdmin: boolean): { subject: string; html: string } {
  if (toAdmin) {
    const english = adminEnglishTemplates(data)[templateSlug];
    if (english) return english;
  }
  const templates: Record<string, { subject: string; html: string }> = {
    ...lifecycleTemplates(data),
    ...packageTemplates(data, (c, preheader) => wrapEmail(c, { preheader })),
    ...subscriberTemplates(toAdmin ? { ...data, language: "en" } : data),
    ...employerTemplates(data),
  };
  const template = templates[templateSlug];
  // An unknown slug must never fall back to another email (it used to send "welcome").
  if (!template) throw new Error(`Unknown email template: ${templateSlug}`);
  return template;
}

// The small label above each email's headline: [Albanian, English].
const EYEBROWS: Record<string, [string, string]> = {
  "welcome": ["Mirë se vini", "Welcome"],
  "employer-welcome": ["Mirë se vini", "Welcome"],
  "weekly-job-alert": ["Punët e javës", "This week's jobs"],
  "weekly-digest": ["Punët e javës", "This week's jobs"],
  "job-match": ["Punë për ju", "Jobs for you"],
  "application-confirmation": ["Aplikimi u dërgua", "Application sent"],
  "application-status": ["Aplikimi juaj", "Your application"],
  "application-viewed": ["Aplikimi u pa", "Application viewed"],
  "interview-scheduled": ["Intervistë", "Interview"],
  "new-applicant": ["Aplikant i ri", "New applicant"],
  "job-expiring": ["Njoftimi juaj", "Your listing"],
  "subscribe-confirm": ["Njoftimet për punë", "Job alerts"],
  "profile-incomplete": ["Profili juaj", "Your profile"],
  "resume-upload-reminder": ["CV-ja juaj", "Your CV"],
  "resume-reminder-1": ["CV-ja juaj", "Your CV"],
  "resume-reminder-2": ["CV-ja juaj", "Your CV"],
  "resume-reminder-final": ["CV-ja juaj", "Your CV"],
  "reactivation": ["Punë të reja", "New jobs"],
  "role-upgrade-employer": ["Llogaria juaj", "Your account"],
  "payment-receipt": ["Pagesa", "Payment"],
  "payment-failed": ["Pagesa", "Payment"],
  "invoice-overdue": ["Fatura", "Invoice"],
  "subscription-renewal": ["Abonimi", "Subscription"],
  "subscription-expired": ["Abonimi", "Subscription"],
  "ad-performance-weekly": ["Raporti javor", "Weekly report"],
  "admin-payment-notification": ["Pagesë e re", "New payment"],
  "employer-unread-reminder": ["Aplikime të palexuara", "Unread applications"],
  "invoice-created": ["Fatura", "Invoice"],
  "job-payment-completed": ["Pagesa", "Payment"],
};

// Alerts to site admins (and the info@ inbox) are sent in English.
// deno-lint-ignore no-explicit-any
async function isAdminRecipient(supabase: any, email: string): Promise<boolean> {
  const address = email.trim().toLowerCase();
  if (address === "info@jobs.al") return true;
  const { data: profiles } = await supabase.from("profiles").select("id").ilike("email", address).limit(5);
  const ids = (profiles || []).map((row: { id: string }) => row.id);
  if (!ids.length) return false;
  const { data: roles } = await supabase.from("user_roles").select("user_id").in("user_id", ids).eq("role", "admin").limit(1);
  return !!roles?.length;
}

const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

// ==================== MAIN HANDLER ====================

interface SendEmailRequest {
  to: string;
  templateSlug: string;
  data?: Record<string, string>;
  userId?: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const internalCheck = await requireInternal(req);
    const authorizationCheck = internalCheck.ok ? internalCheck : await requireAdmin(req);
    if (!authorizationCheck.ok) return authorizationCheck.response;
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { to, templateSlug, data = {}, userId }: SendEmailRequest = await req.json();

    if (!to || !templateSlug) {
      throw new Error("Missing required fields: to, templateSlug");
    }

    // Get email template
    const toAdmin = await isAdminRecipient(supabase, to).catch(() => false);
    const template = getEmailTemplate(templateSlug, sanitizeEmailData(data), toAdmin);
    {
      const english = toAdmin || String(data.language ?? "") === "en" || templateSlug === "admin-payment-notification";
      const label = EYEBROWS[templateSlug] || (templateSlug.startsWith("package-") || templateSlug.startsWith("subscription-") ? ["Paketa juaj", "Your package"] : null);
      template.html = template.html.replace(EYEBROW_SLOT, label ? eyebrowRow(label[english ? 1 : 0], english ? "en" : "sq") : "");
    }

    // Job-alert emails carry a one-click unsubscribe header (RFC 8058).
    const unsubscribeToken = String(data.unsubscribeToken ?? "").trim();
    const headers = templateSlug === "weekly-job-alert" && /^[0-9a-f-]{36}$/i.test(unsubscribeToken)
      ? {
        "List-Unsubscribe": `<${supabaseUrl}/functions/v1/subscribe?action=unsubscribe&token=${unsubscribeToken}>, <mailto:info@jobs.al?subject=unsubscribe>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      }
      : undefined;

    // Send email via Resend
    // Employer replies to a new-applicant alert go straight to the candidate.
    const applicantEmail = String(data.applicantEmail ?? "").trim();
    const replyTo = templateSlug === "new-applicant" && EMAIL_RE.test(applicantEmail) ? applicantEmail : undefined;

    const emailResponse = await resend.emails.send({
      from: "Jobs.al <info@jobs.al>",
      to: [to],
      subject: template.subject,
      html: await withSocialLinks(template.html, templateSlug),
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(headers ? { headers } : {}),
    });

    const didFail = !!emailResponse.error;
    if (didFail) {
      console.error("Resend send failed:", emailResponse.error);
    } else {
      console.log("Email sent successfully:", emailResponse.data?.id);
    }

    // Log the email (accurate status)
    const { error: logError } = await supabase.from("email_logs").insert({
      user_id: userId || null,
      template_slug: templateSlug,
      email_to: to,
      subject: template.subject,
      status: didFail ? "failed" : "sent",
      sent_at: new Date().toISOString(),
      error_message: emailResponse.error?.message || null,
      metadata: data,
    });

    if (logError) {
      console.error("Error logging email:", logError);
    }

    return new Response(
      JSON.stringify({
        success: !didFail,
        data: emailResponse.data,
        error: emailResponse.error?.message || null,
      }),
      {
        status: didFail ? 502 : 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  } catch (error: any) {
    console.error("Error in send-email function:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
});
