// Sends the account emails that Supabase's own mailer can't: a fresh confirmation
// link and a password reset link, both through Resend from info@jobs.al.
// Links carry a token_hash and land on jobs.al pages that verify it in the browser,
// so they don't depend on the Auth "Site URL" or the redirect allow list.
// Always answers { success: true } so the form can't be used to test which emails exist.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { button, h1, p, withSocialLinks, wrapEmail } from "../_shared/emailLayout.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({
  action: z.enum(["confirm", "reset"]),
  email: z.string().trim().email().max(255),
});

const SITE = "https://jobs.al";
const THROTTLE_MS = 60_000; // one email per address per minute

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ok = json({ success: true });
  try {
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: "Enter a valid email address." }, 400);
    const { action } = parsed.data;
    const email = parsed.data.email.toLowerCase();

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!supabaseUrl || !serviceRoleKey || !resendKey) return json({ error: "Email service is not configured." }, 500);
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });

    // Look the user up before making a link, so a throttled request never kills a live link.
    const { data: rows, error: lookupError } = await admin.rpc("auth_user_email_status", { p_email: email });
    if (lookupError) {
      console.error("auth-email lookup failed", lookupError.message);
      return json({ error: "Please try again shortly." }, 500);
    }
    const found = Array.isArray(rows) ? rows[0] : null;
    if (!found) return ok;
    if (action === "confirm" && found.confirmed) return ok; // already confirmed: nothing to send

    const appMeta = (found.app_meta ?? {}) as Record<string, unknown>;
    const last = Date.parse(String(appMeta.auth_email_sent_at ?? ""));
    if (Number.isFinite(last) && Date.now() - last < THROTTLE_MS) return ok;

    // magiclink confirms an unconfirmed email when used; recovery lets them set a new password
    // (and also confirms the email, so it rescues people who never confirmed).
    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: action === "confirm" ? "magiclink" : "recovery",
      email,
    });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash) {
      console.error("auth-email generateLink failed", linkError?.message ?? "no token");
      return json({ error: "Could not prepare the email. Please try again." }, 502);
    }

    const url = action === "confirm"
      ? `${SITE}/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=magiclink`
      : `${SITE}/reset-password?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`;

    const content = action === "confirm"
      ? h1("Konfirmoni llogarinë tuaj", "Confirm your Jobs.al account")
        + p("Ja lidhja e re për të konfirmuar emailin dhe për të hyrë në llogari.")
        + p("<em>Here is a new link to confirm your email and sign in to your account.</em>", true)
        + button("Konfirmo llogarinë / Confirm account", url)
      : h1("Vendosni një fjalëkalim të ri", "Reset your Jobs.al password")
        + p("Klikoni butonin më poshtë për të vendosur një fjalëkalim të ri.")
        + p("<em>Click the button below to set a new password.</em>", true)
        + button("Ndrysho fjalëkalimin / Reset password", url)
        + p("Nëse nuk e kërkuat këtë, injorojeni këtë email. / <em>If you didn't ask for this, you can ignore this email.</em>", true);

    const html = await withSocialLinks(wrapEmail(
      content
      + p(`Nëse butoni nuk funksionon, hapni këtë lidhje / If the button does not work, open this link:<br><a href="${url}" style="color:#E9282B;word-break:break-all;">${url}</a>`, true),
      { preheader: action === "confirm" ? "Lidhja e re për konfirmimin e llogarisë suaj në Jobs.al." : "Lidhja për të ndryshuar fjalëkalimin tuaj në Jobs.al.", signOff: false },
    ), action === "confirm" ? "auth_confirm" : "auth_reset");

    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Jobs.al <info@jobs.al>",
        to: [email],
        subject: action === "confirm"
          ? "Confirm your Jobs.al account / Konfirmo llogarinë"
          : "Reset your Jobs.al password / Ndrysho fjalëkalimin",
        html,
      }),
    });
    if (!sent.ok) {
      console.error(`auth-email Resend status ${sent.status}`);
      return json({ error: "Could not send the email. Please try again shortly." }, 502);
    }

    await admin.auth.admin.updateUserById(found.user_id, {
      app_metadata: { ...appMeta, auth_email_sent_at: new Date().toISOString() },
    });
    return ok;
  } catch (error) {
    console.error("auth-email failed", error instanceof Error ? error.message : "unknown error");
    return json({ error: "Please try again shortly." }, 500);
  }
});

