// Renders the real Jobs.al emails in the browser for the admin Emails page.
// Uses the same template code the send-email function uses, so previews match what is sent.
import { lifecycleTemplates } from "../../supabase/functions/send-email/templates.ts";
import { packageTemplates } from "../../supabase/functions/send-email/packageTemplates.ts";
import { subscriberTemplates, employerTemplates, adminEnglishTemplates } from "../../supabase/functions/send-email/subscriberTemplates.ts";
import { EYEBROW_SLOT, eyebrowRow, wrapEmail, fillSocialLinks } from "../../supabase/functions/_shared/emailLayout.ts";
import { sanitizeEmailData } from "../../supabase/functions/_shared/emailSecurity.ts";

export type Audience = "Job seekers" | "Employers" | "Subscribers" | "Admins";
export interface EmailDef {
  slug: string; name: string; to: Audience; when: string; langs: ("SQ" | "EN")[]; eyebrow: [string, string];
  sample: Record<string, string>; group: "Job seekers" | "Employers" | "Job alerts" | "Payments" | "Admin";
}

const JOBS = JSON.stringify([
  { title: "B2B Sales Account Manager", company: "Prime Partners", location: "Tirana", type: "Full time", slug: "b2b-sales-account-manager", salary: "ALL 120,000", featured: "1", matchScore: "86" },
  { title: "Front Office Agent", company: "Seaview Hotels", location: "Durrës", type: "Seasonal", slug: "front-office-agent" },
  { title: "Junior Accountant", company: "Finmark Advisory", location: "Tirana", type: "Full time", slug: "junior-accountant" },
]);
const PKG = { name: "Arta", companyName: "Finmark Advisory", packageName: "Corporate Pilot", amount: "€200.00", credits: "5", duration: "3 muaj / months", startDate: "15.12.2026", offerDeadline: "31.12.2026", expiryDate: "15.03.2027", orderId: "8AB12345CD678901E", paymentDate: "13.12.2026", renewalDate: "13.01.2027", creditsLeft: "1", creditsUsed: "4" };

const LIST: EmailDef[] = [
  { slug: "welcome", name: "Welcome", to: "Job seekers", when: "Right after sign-up", langs: ["SQ"], eyebrow: ["Mirë se vini", "Welcome"], sample: { name: "Arta" }, group: "Job seekers" },
  { slug: "application-confirmation", name: "Application sent", to: "Job seekers", when: "Right after they apply for a job", langs: ["SQ", "EN"], eyebrow: ["Aplikimi u dërgua", "Application sent"], sample: { name: "Arta", jobTitle: "Junior Accountant", company: "Finmark Advisory", location: "Tirana" }, group: "Job seekers" },
  { slug: "application-viewed", name: "Application viewed", to: "Job seekers", when: "The first time an employer opens their application", langs: ["SQ", "EN"], eyebrow: ["Aplikimi u pa", "Application viewed"], sample: { name: "Arta", jobTitle: "Junior Accountant", company: "Finmark Advisory", location: "Tirana" }, group: "Job seekers" },
  { slug: "job-match", name: "Jobs that match your CV", to: "Job seekers", when: "Daily, when new jobs match their CV", langs: ["SQ"], eyebrow: ["Punë për ju", "Jobs for you"], sample: { name: "Arta", jobs: JOBS, matchCount: "3" }, group: "Job seekers" },
  { slug: "job-expiring", name: "Saved job ending soon", to: "Job seekers", when: "Before a job they saved closes", langs: ["SQ"], eyebrow: ["Njoftimi juaj", "Your listing"], sample: { name: "Arta", jobTitle: "Front Office Agent", company: "Seaview Hotels", location: "Durrës", daysLeft: "3", jobSlug: "front-office-agent" }, group: "Job seekers" },
  { slug: "resume-reminder-1", name: "CV reminder (day 3)", to: "Job seekers", when: "Scheduled reminder, 3 days without a CV", langs: ["SQ"], eyebrow: ["CV-ja juaj", "Your CV"], sample: { name: "Arta" }, group: "Job seekers" },
  { slug: "resume-reminder-2", name: "CV reminder (day 7)", to: "Job seekers", when: "Scheduled reminder, 7 days without a CV", langs: ["SQ"], eyebrow: ["CV-ja juaj", "Your CV"], sample: { name: "Arta" }, group: "Job seekers" },
  { slug: "resume-reminder-final", name: "CV reminder (last)", to: "Job seekers", when: "Scheduled reminder, last one", langs: ["SQ"], eyebrow: ["CV-ja juaj", "Your CV"], sample: { name: "Arta" }, group: "Job seekers" },
  { slug: "profile-incomplete", name: "Finish your profile", to: "Job seekers", when: "Scheduled reminder, profile not complete", langs: ["SQ"], eyebrow: ["Profili juaj", "Your profile"], sample: { name: "Arta", completionPercent: "60", missingFields: "telefon, qyteti" }, group: "Job seekers" },
  { slug: "reactivation", name: "We missed you", to: "Job seekers", when: "Scheduled, after a long time away", langs: ["SQ"], eyebrow: ["Punë të reja", "New jobs"], sample: { name: "Arta" }, group: "Job seekers" },
  { slug: "subscribe-confirm", name: "Confirm job alerts", to: "Subscribers", when: "After the job alert form", langs: ["SQ", "EN"], eyebrow: ["Njoftimet për punë", "Job alerts"], sample: { confirmUrl: "https://jobs.al/subscribe/confirm" }, group: "Job alerts" },
  { slug: "weekly-job-alert", name: "Weekly job alert", to: "Subscribers", when: "Mondays, morning", langs: ["SQ", "EN"], eyebrow: ["Punët e javës", "This week's jobs"], sample: { jobs: JOBS, total: "3", field: "Sales", city: "Tirana", unsubscribeUrl: "https://jobs.al/unsubscribe" }, group: "Job alerts" },
  { slug: "new-applicant", name: "New applicant", to: "Employers", when: "When someone applies", langs: ["SQ"], eyebrow: ["Aplikant i ri", "New applicant"], sample: { employerName: "Dritan", jobTitle: "Junior Accountant", companyName: "Finmark Advisory", applicantName: "Arta Hoxha", applicantEmail: "arta@example.com", totalApplications: "12", jobId: "1" }, group: "Employers" },
  { slug: "employer-unread-reminder", name: "Applications waiting", to: "Employers", when: "When you press Remind employers", langs: ["SQ"], eyebrow: ["Aplikime të palexuara", "Unread applications"], sample: { companyName: "Finmark Advisory", employerName: "Dritan", count: "4", oldestDays: "5" }, group: "Employers" },
  { slug: "role-upgrade-employer", name: "Now an employer", to: "Employers", when: "When you change someone to employer", langs: ["SQ"], eyebrow: ["Llogaria juaj", "Your account"], sample: { name: "Dritan" }, group: "Employers" },
  { slug: "package-offer-ready", name: "Package offer ready", to: "Employers", when: "When you create an offer", langs: ["SQ", "EN"], eyebrow: ["Paketa juaj", "Your package"], sample: PKG, group: "Payments" },
  { slug: "package-payment-completed", name: "Package paid", to: "Employers", when: "After a package payment", langs: ["SQ", "EN"], eyebrow: ["Paketa juaj", "Your package"], sample: PKG, group: "Payments" },
  { slug: "job-payment-completed", name: "Job paid and live", to: "Employers", when: "After paying for a job", langs: ["SQ", "EN"], eyebrow: ["Pagesa", "Payment"], sample: { ...PKG, packageName: "Featured job", amount: "€45.00", jobTitle: "Junior Accountant" }, group: "Payments" },
  { slug: "package-subscribed", name: "Monthly package started", to: "Employers", when: "After subscribing to a monthly package", langs: ["SQ", "EN"], eyebrow: ["Paketa juaj", "Your package"], sample: { ...PKG, packageName: "Business", amount: "€139.00", credits: "10" }, group: "Payments" },
  { slug: "subscription-renewed", name: "Monthly package renewed", to: "Employers", when: "Each monthly renewal", langs: ["SQ", "EN"], eyebrow: ["Paketa juaj", "Your package"], sample: { ...PKG, packageName: "Business", amount: "€139.00" }, group: "Payments" },
  { slug: "subscription-cancelled", name: "Auto-renewal cancelled", to: "Employers", when: "When they cancel renewal", langs: ["SQ", "EN"], eyebrow: ["Paketa juaj", "Your package"], sample: { ...PKG, packageName: "Business" }, group: "Payments" },
  { slug: "package-credits-low", name: "Job posts running low", to: "Employers", when: "When few job posts are left", langs: ["SQ", "EN"], eyebrow: ["Paketa juaj", "Your package"], sample: PKG, group: "Payments" },
  { slug: "invoice-created", name: "Invoice", to: "Employers", when: "When you send an invoice", langs: ["SQ", "EN"], eyebrow: ["Fatura", "Invoice"], sample: { name: "Dritan", invoiceNumber: "INV-2026-001005", amount: "200.00", currency: "EUR", dueDate: "27 Dec 2026" }, group: "Payments" },
  { slug: "admin-payment-notification", name: "New payment (to you)", to: "Admins", when: "After any payment", langs: ["EN"], eyebrow: ["Pagesë e re", "New payment"], sample: { ...PKG, name: "Dritan Meta", email: "dritan@finmark.al" }, group: "Admin" },
];

// Payment emails carry Albanian and English in one message; only the job-alert emails switch language.
export const EMAILS: (EmailDef & { bilingual: boolean; switchable: boolean })[] = LIST.map((e) => ({
  ...e,
  bilingual: e.group === "Payments",
  switchable: e.group === "Job alerts" || e.slug === "application-confirmation" || e.slug === "application-viewed",
}));

/** Builds the email exactly as send-email would, with sample data and the saved social links. */
export function renderEmail(def: EmailDef, lang: "sq" | "en", social: Record<string, string>): { subject: string; html: string } {
  const data = sanitizeEmailData({ ...def.sample, language: lang });
  const toAdmin = def.to === "Admins";
  const all: Record<string, { subject: string; html: string }> = {
    ...lifecycleTemplates(data),
    ...packageTemplates(data, (c, preheader) => wrapEmail(c, { preheader })),
    ...subscriberTemplates(data),
    ...employerTemplates(data),
    ...(toAdmin ? adminEnglishTemplates(data) : {}),
  };
  const t = all[def.slug];
  if (!t) return { subject: def.name, html: "<p style='font-family:sans-serif;padding:24px'>This email has no template.</p>" };
  const english = toAdmin || lang === "en";
  const html = t.html.replace(EYEBROW_SLOT, eyebrowRow(def.eyebrow[english ? 1 : 0], english ? "en" : "sq"));
  return { subject: t.subject, html: fillSocialLinks(html, social) };
}
