// Emails for public job-alert subscribers (Albanian or English, by data.language)
// and English versions of alerts that admins receive.
// All values in `data` are already HTML-escaped by sanitizeEmailData.
import { button, details, fmtDate, h1, link, p, wrapEmail } from "../_shared/emailLayout.ts";

type D = Record<string, string>;
type T = { subject: string; html: string };

const RED = "#CF1F2A";
const INK = "#16181D";
const MUTED = "#6B7079";
const GREEN = "#1F6B3E";
const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Arial,Helvetica,sans-serif";

const PALETTE = [["#EAF1FB", "#1D4F91"], ["#FCEDEE", "#A8141F"], ["#FFF3DF", "#8A5300"], ["#E9F6EE", "#1F6B3E"], ["#EEF0F3", "#4A4F59"]];
const colorFor = (seed: string) => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};
const initials = (name: string) =>
  (name || "J").replace(/&[a-z#0-9]+;/gi, "").split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "J";

const parseJobs = (raw?: string): Record<string, string>[] => {
  try { const j = JSON.parse(raw || "[]"); return Array.isArray(j) ? j : []; } catch { return []; }
};

/** One job row: initials avatar, title, company · city · type, salary on the right. */
function jobRow(j: Record<string, string>, url: string): string {
  const [bg, fg] = colorFor(j.company || j.title || "");
  const meta = [j.company, j.location, j.type].filter(Boolean).join(" · ");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;"><tr><td style="border:1px solid #E6E4E0;border-radius:12px;padding:14px;">
<a href="${url}" style="text-decoration:none;color:${INK};display:block;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="middle" style="width:44px;"><div style="width:40px;height:40px;border-radius:10px;background:${bg};color:${fg};font-size:14px;font-weight:700;text-align:center;line-height:40px;font-family:${FONT};">${initials(j.company || j.title)}</div></td>
<td valign="middle" style="padding-left:12px;font-family:${FONT};"><div style="font-size:16px;font-weight:700;color:${INK};line-height:1.3;">${j.title}${j.featured === "1" ? ` <span style="font-size:11px;font-weight:700;color:#8A5300;background:#FFF3DF;border-radius:4px;padding:2px 6px;">★</span>` : ""}</div>
<div style="font-size:13px;color:${MUTED};margin-top:2px;">${meta}</div></td>
${j.salary ? `<td valign="middle" align="right" style="white-space:nowrap;padding-left:8px;font-size:13px;font-weight:700;color:${GREEN};font-family:${FONT};">${j.salary}</td>` : ""}
</tr></table></a></td></tr></table>`;
}

function facebookBox(en: boolean): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 0;"><tr><td style="background:#F7F6F3;border-radius:12px;padding:16px;font-family:${FONT};">
<div style="font-size:15px;font-weight:700;color:${INK};">${en ? "Follow Jobs.al on Facebook" : "Ndiqni Jobs.al në Facebook"}</div>
<div style="font-size:13px;color:${MUTED};margin:4px 0 10px;">${en ? "We post new jobs there every day, before Monday's email." : "Ne publikojmë punët e reja atje çdo ditë, para emailit të së hënës."}</div>
<a href="https://www.facebook.com/jobs.al" style="display:inline-block;background:#1877F2;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:9px 16px;border-radius:8px;">${en ? "Follow the page" : "Ndiqni faqen"}</a>
</td></tr></table>`;
}

export function subscriberTemplates(d: D): Record<string, T> {
  const en = d.language === "en";
  const site = en ? "https://jobs.al/en" : "https://jobs.al";
  return {
    "subscribe-confirm": {
      subject: en ? "Confirm your Jobs.al job alerts" : "Konfirmoni abonimin tuaj në Jobs.al",
      html: wrapEmail(
        h1(en ? "One more step" : "Edhe një hap")
        + p(en
          ? "Confirm your email to start getting a weekly email with new jobs in Albania."
          : "Konfirmoni email-in tuaj për të filluar marrjen e njoftimeve javore për punë të reja në Shqipëri.")
        + button(en ? "Confirm my email" : "Konfirmo abonimin", d.confirmUrl || site)
        + p(en ? "If you didn't ask for this, just ignore this email." : "Nëse nuk e keni kërkuar këtë, thjesht injoroni këtë email.", true),
        { preheader: en ? "One click away from weekly job alerts." : "Një klikim larg njoftimeve javore për punë.", lang: en ? "en" : "sq" },
      ),
    },

    "weekly-job-alert": (() => {
      const jobs = parseJobs(d.jobs);
      const total = Number(d.total || jobs.length) || jobs.length;
      const scope = [d.field, d.city].filter(Boolean).join(" · ");
      const first = jobs[0]?.title || "";
      const n = total;
      const subject = en
        ? `${n} new job${n === 1 ? "" : "s"} for you this week`
        : `${n} punë ${n === 1 ? "e re" : "të reja"} për ju këtë javë`;
      const preheader = en
        ? `${first}${n > 1 ? ` and ${n - 1} more` : ""}${d.city ? ` in ${d.city}` : ""}.`
        : `${first}${n > 1 ? ` dhe ${n - 1} të tjera` : ""}${d.city ? ` në ${d.city}` : ""}.`;
      const intro = en
        ? `Here are this week's newest jobs${d.field ? ` in <b>${d.field}</b>` : ""}${d.city ? ` in <b>${d.city}</b>` : ""}.`
        : `Këto janë punët më të reja të kësaj jave${d.field ? ` në <b>${d.field}</b>` : ""}${d.city ? ` në <b>${d.city}</b>` : ""}.`;
      return {
        subject,
        html: wrapEmail(
          h1(en ? `${n} new job${n === 1 ? "" : "s"} for you` : `${n} punë ${n === 1 ? "e re" : "të reja"} për ju`)
          + p(intro)
          + jobs.map((j) => jobRow(j, `${site}/jobs/${j.slug}`)).join("")
          + button(
            total > jobs.length ? (en ? `See all ${total} jobs` : `Shiko të ${total} punët`) : (en ? "Browse all jobs" : "Shiko të gjitha punët"),
            d.seeAllUrl || `${site}/jobs`,
          )
          + p(
            (en ? "You're getting this because you signed up for job alerts" : "Merrni këtë email sepse aktivizuat njoftimet për punë")
            + (scope ? (en ? ` for <b>${scope}</b>.` : ` për <b>${scope}</b>.`) : ".")
            + (d.unsubscribeUrl ? ` ${link(en ? "Unsubscribe" : "Çregjistrohu", d.unsubscribeUrl)}` : ""),
            true,
          )
          + facebookBox(en),
          { preheader, lang: en ? "en" : "sq", unsubscribeUrl: d.unsubscribeUrl || undefined, signOff: false },
        ),
      };
    })(),
  };
}

/** English versions of alerts, used when the recipient is a site admin. */
export function adminEnglishTemplates(d: D): Record<string, T> {
  return {
    "new-applicant": {
      subject: `New applicant for "${d.jobTitle || "your job"}"`,
      html: wrapEmail(
        h1("You have a new applicant", d.jobTitle || undefined)
        + p(`Hello${d.employerName ? ` ${d.employerName}` : ""},`)
        + p("A candidate just applied for your job on Jobs.al. Their CV is attached to the application.")
        + details([
          ["Applicant", d.applicantName && d.applicantName !== "Kandidat" ? d.applicantName : "Candidate"],
          ["Email", d.applicantEmail],
          ["AI match", d.matchScore ? `${d.matchScore}%` : ""],
          ["Applied on", d.appliedDate || fmtDate(new Date())],
          ["Total applications", d.totalApplications],
        ])
        + button("View the CV and application", d.jobId ? `https://jobs.al/ats/jobs/${d.jobId}` : "https://jobs.al/employer-dashboard")
        + (d.applicantEmail ? p("Reply to this email to contact the candidate directly.", true) : ""),
        { preheader: `${d.applicantName && d.applicantName !== "Kandidat" ? d.applicantName : "A candidate"} applied for ${d.jobTitle || "your job"}.`, lang: "en" },
      ),
    },
  };
}
