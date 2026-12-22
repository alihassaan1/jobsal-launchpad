// Emails for public job-alert subscribers (Albanian or English, by data.language)
// and English versions of alerts that admins receive.
// All values in `data` are already HTML-escaped by sanitizeEmailData.
import { EMAIL_ASSETS, FACEBOOK_URL_TOKEN, FB_BOX_END, FB_BOX_START, button, details, fmtDate, h1, initialsTile, link, p, wrapEmail } from "../_shared/emailLayout.ts";

type D = Record<string, string>;
type T = { subject: string; html: string };

const RED = "#CF1F2A";
const INK = "#16181D";
const MUTED = "#6B7079";
const GREEN = "#1F6B3E";
const FONT = "'Instrument Sans','Helvetica Neue',Helvetica,Arial,sans-serif";

const parseJobs = (raw?: string): Record<string, string>[] => {
  try { const j = JSON.parse(raw || "[]"); return Array.isArray(j) ? j : []; } catch { return []; }
};

/** One job: initials tile, title (with a star when featured), company · city · type, salary pill. */
function jobRow(j: Record<string, string>, url: string, en: boolean): string {
  const meta = [j.company, j.location, j.type].filter(Boolean).join(" · ");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:1px solid #E6E4E0;border-radius:16px;${j.featured === "1" ? "background:#FFFDF7;" : ""}"><tr>
<td valign="middle" style="width:60px;padding:16px 0 16px 16px;"><a href="${url}" style="text-decoration:none;">${initialsTile(j.company || j.title)}</a></td>
<td valign="middle" style="padding:16px 12px;font-family:${FONT};"><a href="${url}" style="text-decoration:none;color:${INK};">
${j.featured === "1" ? `<div style="margin-bottom:4px;"><span style="font-size:10px;font-weight:700;letter-spacing:1px;color:#8A5300;background:#FFF3DF;border-radius:999px;padding:3px 8px;">${en ? "FEATURED" : "E VEÇUAR"}</span></div>` : ""}
<div style="font-size:17px;font-weight:700;color:${INK};line-height:1.3;">${j.title}</div>
<div style="font-size:13px;color:${MUTED};margin-top:3px;">${meta}</div>
${j.salary ? `<div style="margin-top:8px;"><span style="display:inline-block;font-size:13px;font-weight:700;color:${GREEN};background:#E9F6EE;border-radius:8px;padding:4px 9px;">${j.salary}</span></div>` : ""}
</a></td>
<td valign="middle" class="jx-hide" style="width:36px;padding-right:16px;" align="right"><a href="${url}" style="text-decoration:none;font-size:20px;color:${RED};font-weight:700;">&rarr;</a></td>
</tr></table>`;
}

function facebookBox(en: boolean): string {
  return `${FB_BOX_START}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;border-radius:16px;background:#F0F5FE;"><tr>
<td valign="middle" style="width:56px;padding:18px 0 18px 18px;"><img src="${EMAIL_ASSETS}/facebook-blue.png" width="40" height="40" alt="Facebook" style="display:block;border:0;border-radius:20px;background:#1877F2;"></td>
<td valign="middle" style="padding:18px 14px;font-family:${FONT};"><div style="font-size:15px;font-weight:700;color:${INK};">${en ? "Follow Jobs.al on Facebook" : "Ndiqni Jobs.al në Facebook"}</div>
<div style="font-size:13px;color:${MUTED};margin-top:2px;">${en ? "New jobs there every day, before Monday's email." : "Punë të reja atje çdo ditë, para emailit të së hënës."}</div></td>
<td valign="middle" align="right" style="padding:18px 18px 18px 0;"><a href="${FACEBOOK_URL_TOKEN}" style="display:inline-block;background:#1877F2;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:10px 14px;border-radius:10px;white-space:nowrap;">${en ? "Follow" : "Ndiqni"}</a></td>
</tr></table>${FB_BOX_END}`;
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
      // No job counts in the copy: small weekly numbers read badly.
      const subject = en ? "New jobs for you this week" : "Punë të reja për ju këtë javë";
      const preheader = en
        ? `${first}${total > 1 ? " and more" : ""}${d.city ? ` in ${d.city}` : ""}.`
        : `${first}${total > 1 ? " dhe të tjera" : ""}${d.city ? ` në ${d.city}` : ""}.`;
      const intro = en
        ? `Here are this week's newest jobs${d.field ? ` in <b>${d.field}</b>` : ""}${d.city ? ` in <b>${d.city}</b>` : ""}.`
        : `Këto janë punët më të reja të kësaj jave${d.field ? ` në <b>${d.field}</b>` : ""}${d.city ? ` në <b>${d.city}</b>` : ""}.`;
      return {
        subject,
        html: wrapEmail(
          h1(en ? "New jobs for you" : "Punë të reja për ju")
          + p(intro)
          + jobs.map((j) => jobRow(j, `${site}/jobs/${j.slug}`, en)).join("")
          + button(
            total > jobs.length ? (en ? "See all the new jobs" : "Shiko të gjitha punët e reja") : (en ? "Browse all jobs" : "Shiko të gjitha punët"),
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
      subject: `New applicant: ${d.jobTitle || "your job"}${d.companyName ? ` at ${d.companyName}` : ""}`,
      html: wrapEmail(
        h1("You have a new applicant", [d.jobTitle, d.companyName].filter(Boolean).join(" · ") || undefined)
        + p(`Hello${d.employerName ? ` ${d.employerName}` : ""},`)
        + p(`A candidate just applied for <b>${d.jobTitle || "your job"}</b>${d.companyName ? ` at <b>${d.companyName}</b>` : ""} on Jobs.al. Their CV is attached to the application.`)
        + details([
          ["Job", d.jobTitle],
          ["Company", d.companyName],
          ["Applicant", d.applicantName && d.applicantName !== "Kandidat" ? d.applicantName : "Candidate"],
          ["Email", d.applicantEmail],
          ["AI match", d.matchScore ? `${d.matchScore}%` : ""],
          ["Applied on", d.appliedDate || fmtDate(new Date())],
          ["Applicants for this job", d.totalApplications],
        ])
        + button("View the CV and application", d.jobId ? `https://jobs.al/ats/jobs/${d.jobId}` : "https://jobs.al/employer-dashboard")
        + (d.applicantEmail ? p("Reply to this email to contact the candidate directly.", true) : ""),
        { preheader: `${d.applicantName && d.applicantName !== "Kandidat" ? d.applicantName : "A candidate"} applied for ${d.jobTitle || "your job"}${d.companyName ? ` at ${d.companyName}` : ""}.`, lang: "en" },
      ),
    },
  };
}

/** Admin-triggered nudge to an employer who has unread applications (Albanian, with an English line). */
export function employerTemplates(d: D): Record<string, T> {
  const n = Number(d.count || 0) || 0;
  const days = Number(d.oldestDays || 0) || 0;
  return {
    "employer-unread-reminder": {
      subject: n === 1
        ? `Keni 1 aplikim të palexuar në Jobs.al / 1 unread application`
        : `Keni ${n} aplikime të palexuara në Jobs.al / ${n} unread applications`,
      html: wrapEmail(
        h1(n === 1 ? "Një kandidat po pret përgjigje" : "Kandidatët po presin përgjigje", d.companyName || undefined)
        + p(`Përshëndetje${d.employerName ? ` ${d.employerName}` : ""},`)
        + p(n === 1
          ? `Keni <b>1 aplikim</b> në Jobs.al që nuk është hapur ende${days > 1 ? ` (prej ${days} ditësh)` : ""}.`
          : `Keni <b>${n} aplikime</b> në Jobs.al që nuk janë hapur ende${days > 1 ? `, më i vjetri prej ${days} ditësh` : ""}.`)
        + p("Kandidatët që marrin përgjigje shpejt kanë më shumë gjasa ta pranojnë ofertën. Edhe një përgjigje e shkurtër, po ose jo, bën diferencë.")
        + button("Shiko aplikimet", "https://jobs.al/dashboard")
        + p(`<span lang="en">English: you have ${n} unread application${n === 1 ? "" : "s"} on Jobs.al. <a href="https://jobs.al/en/dashboard" style="color:#CF1F2A;">Open your dashboard</a>.</span>`, true),
        { preheader: n === 1 ? "Një kandidat ka aplikuar dhe pret përgjigje." : `${n} kandidatë kanë aplikuar dhe presin përgjigje.` },
      ),
    },
  };
}
