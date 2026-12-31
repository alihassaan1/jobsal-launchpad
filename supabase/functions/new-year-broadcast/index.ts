// One-off New Year 2027 email to every jobs.al account (design: "Email · New Year 2027"
// on the Jobs.al Redesign canvas). Started from Postgres with a single-use internal token.
// Body: {"mode":"dry"} counts recipients, {"mode":"test","testTo":"a@b.c"} sends one copy,
// {"mode":"send"} sends to everyone not yet sent. People who opted out of marketing emails are skipped,
// and anyone already logged as sent is skipped, so a repeated call never sends twice.
import { createClient } from "npm:@supabase/supabase-js@2";

const SLUG = "new-year-2027";
const SUBJECT = "Gëzuar Vitin e Ri 2027 nga Jobs.al";
const A = "https://jobs.al/email";
const F = "'Instrument Sans','Helvetica Neue',Helvetica,Arial,sans-serif";
const D = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif";
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

function tile(title: string, text: string) {
  return `<td class="jx-tile" width="50%" valign="top" style="padding:6px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#F7F6F3;border-radius:14px;padding:18px 18px 16px;vertical-align:top;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="width:36px;height:36px;border-radius:10px;background:#FCEDEE;text-align:center;vertical-align:middle;"><img src="${A}/diamond.png" width="14" height="14" alt="" style="display:inline-block;border:0;"></td></tr></table>
<div style="font-family:${D};font-size:17px;font-weight:800;color:#16181D;letter-spacing:-0.3px;margin-top:12px;">${title}</div>
<div style="font-size:13px;line-height:1.5;color:#6B7079;margin-top:3px;">${text}</div></td></tr></table></td>`;
}

function buildHtml(social: Record<string, string>) {
  const fbBox = social.social_facebook ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;border-radius:16px;background:#F0F5FE;"><tr>
<td valign="middle" style="width:56px;padding:18px 0 18px 18px;"><img src="${A}/facebook-blue.png" width="40" height="40" alt="Facebook" style="display:block;border:0;border-radius:20px;background:#1877F2;"></td>
<td valign="middle" style="padding:18px 14px;font-family:${F};"><div style="font-size:15px;font-weight:700;color:#16181D;">Nisni 2027 me ne në Facebook</div><div style="font-size:13px;color:#6B7079;margin-top:2px;">Punë të reja çdo ditë, para emailit të së hënës.</div></td>
<td valign="middle" align="right" style="padding:18px 18px 18px 0;"><a href="https://jobs.al/go/facebook?src=email&amp;p=fb_box&amp;e=${SLUG}" style="display:inline-block;background:#1877F2;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:10px 14px;border-radius:10px;white-space:nowrap;">Ndiqni</a></td>
</tr></table>` : "";
  const icons = ([["social_facebook", "facebook", "Facebook"], ["social_instagram", "instagram", "Instagram"], ["social_linkedin", "linkedin", "LinkedIn"], ["social_youtube", "youtube", "YouTube"], ["social_tiktok", "tiktok", "TikTok"]] as const)
    .filter(([k]) => social[k])
    .map(([k, img, label]) => `<td style="padding:0 5px;"><a href="${k === "social_facebook" ? `https://jobs.al/go/facebook?src=email&amp;p=footer&amp;e=${SLUG}` : social[k].replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" style="text-decoration:none;"><img src="${A}/${img}.png" width="32" height="32" alt="${label}" style="display:block;width:32px;height:32px;border:0;border-radius:16px;background:#FFFFFF;"></a></td>`).join("");
  return `<!doctype html><html lang="sq"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>Jobs.al</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&amp;family=Instrument+Sans:wght@400;600;700&amp;display=swap" rel="stylesheet">
<style>@media (max-width:620px){.jx-outer{padding:0!important}.jx-card{border-radius:0!important}.jx-pad{padding-left:22px!important;padding-right:22px!important}.jx-h1{font-size:30px!important}.jx-tile{display:block!important;width:100%!important}}a{color:#CF1F2A;}</style></head>
<body style="margin:0;padding:0;background:#EFEDE8;font-family:${F};color:#16181D;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">Faleminderit që ishit me ne në 2026. Ja çfarë sjell viti i ri.&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFEDE8;"><tr><td class="jx-outer" align="center" style="padding:32px 12px;">
<table role="presentation" class="jx-card" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:20px;overflow:hidden;">
<tr><td style="background:#16181D;"><a href="https://jobs.al" style="text-decoration:none;color:#FFFFFF;"><img src="${A}/header.png" width="600" alt="jobs.al" style="display:block;width:100%;max-width:600px;height:auto;border:0;background:#16181D;color:#FFFFFF;font-family:${D};font-size:30px;font-weight:800;line-height:132px;text-indent:36px;"></a></td></tr>
<tr><td style="padding:24px 24px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1E1417;border-radius:18px;overflow:hidden;"><tr><td style="padding:24px 16px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="padding-left:8px;"><span style="display:inline-block;background:#CF1F2A;color:#FFFFFF;font-family:${D};font-size:15px;font-weight:800;letter-spacing:-0.3px;padding:7px 12px;border-radius:8px;">jobs.al</span></td>
<td align="right" style="padding-right:8px;font-size:13px;color:#D9C9CC;">Nga të gjithë ne në Jobs.al</td>
</tr></table>
<div style="padding:18px 0 0;"><img src="${A}/new-year-2027.png" width="520" alt="2027 mbi qiellin e Tiranës me fishekzjarre" style="display:block;width:100%;max-width:520px;height:auto;border:0;background:#1E1417;color:#FFFFFF;"></div>
</td></tr>
<tr><td class="jx-pad" style="padding:26px 32px 32px;">
<h1 class="jx-h1" style="margin:0 0 6px;font-family:${D};font-size:38px;line-height:1.08;font-weight:800;letter-spacing:-0.9px;color:#FFFFFF;">Gëzuar Vitin e Ri!</h1>
<p style="margin:0 0 16px;font-size:15px;color:#B9A9AD;">Happy New Year from all of us at Jobs.al</p>
<p style="margin:0 0 10px;font-size:16px;line-height:1.65;color:#EDE4E6;">Faleminderit që besuat te Jobs.al në 2026, për të kërkuar punë, për të aplikuar dhe për të gjetur njerëzit e duhur për ekipin tuaj. Ju urojmë një vit të mbarë, me shëndet dhe me hapa të rinj në karrierë.</p>
<p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#B9A9AD;"><em>Thank you for trusting Jobs.al in 2026. We wish you a healthy year and a great next step in your career.</em></p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:12px;background:#CF1F2A;"><a href="https://jobs.al/jobs?utm_source=jobsal_email&amp;utm_medium=email&amp;utm_campaign=${SLUG}" style="display:inline-block;padding:16px 28px;font-family:${F};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">Shiko punët e reja &rarr;</a></td></tr></table>
</td></tr></table>
</td></tr>
<tr><td class="jx-pad" style="padding:34px 40px 8px;font-family:${F};">
<div style="font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#CF1F2A;">2026 në Jobs.al</div>
<h2 style="margin:6px 0 6px;font-family:${D};font-size:24px;line-height:1.2;font-weight:800;letter-spacing:-0.4px;color:#16181D;">Çfarë ndryshoi këtë vit</h2>
<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#33373F;">Ndërtuam një Jobs.al më të shpejtë dhe më të thjeshtë për të gjithë.</p>
</td></tr>
<tr><td style="padding:0 34px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr>${tile("Faqe e re", "Dizajn i ri, më i shpejtë në telefon dhe kompjuter.")}${tile("Edhe në anglisht", "Jobs.al tani flet shqip dhe anglisht.")}</tr>
<tr>${tile("CV falas", "Krijoni një CV profesionale në pak minuta.")}${tile("Njoftime për punë", "Punët e reja në email, çdo të hënë.")}</tr>
</table></td></tr>
<tr><td class="jx-pad" style="padding:20px 40px 36px;font-size:16px;line-height:1.65;font-family:${F};color:#33373F;">
<p style="margin:0 0 16px;">Në 2027 vazhdojmë me më shumë punë, më shumë kompani dhe mjete të reja për kandidatët dhe punëdhënësit. Ju faleminderit që jeni pjesë e Jobs.al.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 10px;"><tr><td style="border-radius:12px;border:1.5px solid #16181D;"><a href="https://jobs.al/ai-resume-builder?utm_source=jobsal_email&amp;utm_medium=email&amp;utm_campaign=${SLUG}" style="display:inline-block;padding:13px 24px;font-family:${F};font-size:15px;font-weight:700;color:#16181D;text-decoration:none;border-radius:12px;">Përditëso CV-në për 2027</a></td></tr></table>
${fbBox}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;border-top:1px solid #E6E4E0;"><tr>
<td valign="top" style="width:26px;padding-top:20px;"><img src="${A}/diamond.png" width="14" height="14" alt="" style="display:block;border:0;"></td>
<td style="padding-top:18px;font-size:15px;line-height:1.55;color:#33373F;">Gëzuar dhe për shumë vjet,<br><b style="color:#16181D;">Ekipi i Jobs.al</b></td>
</tr></table>
</td></tr>
<tr><td style="background:#F7F6F3;padding:18px 0 0;line-height:0;font-size:0;"><img src="${A}/skyline.png" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>
<tr><td class="jx-pad" align="center" style="background:#16181D;padding:30px 40px 32px;font-family:${F};">
<div style="font-family:${D};font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#FFFFFF;">jobs<span style="color:#FF4B55;">.al</span></div>
<div style="margin:6px 0 18px;font-size:13px;color:#A9ADB5;">Punë në Shqipëri, për ata që jetojnë këtu dhe ata që duan të vijnë.</div>
${icons ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 18px;"><tr>${icons}</tr></table>` : ""}
<div style="font-size:13px;line-height:1.9;color:#A9ADB5;"><a href="https://jobs.al/jobs" style="color:#FFFFFF;text-decoration:none;">Punë</a> &nbsp;·&nbsp; <a href="https://jobs.al/companies" style="color:#FFFFFF;text-decoration:none;">Kompani</a> &nbsp;·&nbsp; <a href="https://jobs.al/ai-resume-builder" style="color:#FFFFFF;text-decoration:none;">Krijo CV</a> &nbsp;·&nbsp; <a href="mailto:info@jobs.al" style="color:#FFFFFF;text-decoration:none;">info@jobs.al</a></div>
<div style="margin-top:14px;padding-top:14px;border-top:1px solid #2A2D34;font-size:12px;line-height:1.7;color:#7D828C;">© 2026 Jobs.al · <a href="mailto:info@jobs.al?subject=Unsubscribe" style="color:#A9ADB5;">Çregjistrohu nga emailet</a></div>
</td></tr>
</table>
</td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!url || !key || !resendKey) return json({ error: "Not configured" }, 500);
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

  const token = req.headers.get("x-internal-secret") ?? "";
  const { data: allowed } = token ? await admin.rpc("consume_internal_cron_token", { _token: token, _task: "new-year-broadcast" }) : { data: false };
  if (allowed !== true) return json({ error: "Internal authentication required" }, 401);

  const body = await req.json().catch(() => ({}));
  const mode = body?.mode === "send" ? "send" : body?.mode === "test" ? "test" : "dry";

  // Recipients: every account (confirmed or not, as Ali asked), not banned, not opted out, not already sent this email.
  const users: { id: string; email: string }[] = [];
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return json({ error: "Could not list users" }, 500);
    for (const u of data.users) {
      const banned = u.banned_until && new Date(u.banned_until) > new Date();
      if (u.email && !banned && EMAIL_RE.test(u.email)) users.push({ id: u.id, email: u.email.toLowerCase() });
    }
    if (data.users.length < 1000) break;
  }
  const { data: optedOut } = await admin.from("user_email_preferences").select("user_id").or("marketing_emails.eq.false,unsubscribed_at.not.is.null");
  const skip = new Set((optedOut ?? []).map((r: { user_id: string }) => r.user_id));
  const { data: done } = await admin.from("email_logs").select("email_to").eq("template_slug", SLUG).eq("status", "sent").limit(10000);
  const sentBefore = new Set((done ?? []).map((r: { email_to: string }) => String(r.email_to).toLowerCase()));
  const seen = new Set<string>();
  let list = users.filter((u) => !skip.has(u.id) && !sentBefore.has(u.email) && !seen.has(u.email) && seen.add(u.email));

  if (mode === "dry") return json({ mode, confirmed: users.length, optedOut: skip.size, alreadySent: sentBefore.size, toSend: list.length });
  if (mode === "test") {
    const to = String(body?.testTo ?? "").trim().toLowerCase();
    if (!EMAIL_RE.test(to)) return json({ error: "testTo is required" }, 400);
    list = [{ id: "", email: to }];
  }

  const { data: settings } = await admin.from("admin_settings").select("key,value").like("key", "social_%");
  const social: Record<string, string> = {};
  for (const r of settings ?? []) {
    const v = typeof r.value === "string" ? r.value.trim() : "";
    if (/^https:\/\/[^\s"'<>]+$/i.test(v)) social[r.key] = v;
  }
  const html = buildHtml(social);

  let sent = 0, failed = 0;
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(chunk.map((u) => ({
        from: "Jobs.al <info@jobs.al>",
        to: [u.email],
        subject: SUBJECT,
        html,
        headers: { "List-Unsubscribe": "<mailto:info@jobs.al?subject=Unsubscribe>" },
      }))),
    });
    const ok = r.ok;
    const errText = ok ? null : (await r.text()).slice(0, 300);
    if (ok) sent += chunk.length; else failed += chunk.length;
    if (mode === "send") {
      await admin.from("email_logs").insert(chunk.map((u) => ({
        user_id: u.id || null, template_slug: SLUG, email_to: u.email, subject: SUBJECT,
        status: ok ? "sent" : "failed", sent_at: new Date().toISOString(), error_message: errText, metadata: { campaign: SLUG },
      })));
    }
    if (!ok) console.error(`Batch ${i / 100 + 1} failed: ${r.status} ${errText}`);
    await new Promise((res) => setTimeout(res, 600)); // stay under Resend's rate limit
  }
  return json({ mode, sent, failed, total: list.length });
});
