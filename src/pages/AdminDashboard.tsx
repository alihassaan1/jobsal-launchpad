import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@/lib/router";
import { LoadingState } from "@/components/admin/LoadingState";
import RemindEmployersDialog, { ReminderTarget } from "@/components/admin/RemindEmployersDialog";
import { AdminApplication, isViewed, loadAllApplications, unreadByCompany } from "@/lib/adminApplications";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const DAY = 86_400_000;
const BANNER_SPACES = 4; // home_top, jobs_list, job_detail_sidebar, blog_post
const eur = (cents: number) => `€${(cents / 100).toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;

interface Data {
  apps: AdminApplication[];
  roles: { role: string; created_at: string }[];
  liveJobs: number; featuredJobs: number;
  companies: number; verified: number;
  cvs: number;
  revenueCents: number; activePackages: number; openQuotes: number; unpaidInvoices: number;
  bannersLive: number; alertEmails60: number;
}

async function count(q: PromiseLike<{ count: number | null }>) {
  const { count: c } = await q;
  return c ?? 0;
}

async function loadData(): Promise<Data> {
  const now = new Date();
  const nowIso = now.toISOString();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const since60 = new Date(now.getTime() - 60 * DAY).toISOString();
  const sb = supabase as any;

  const [apps, roles, liveJobs, featuredJobs, companies, verified, cvs, orders, paidOffers, activeSubs, offers, invoices, banners, alertEmails60] = await Promise.all([
    loadAllApplications((from, to) => sb.rpc("admin_list_applications").range(from, to)),
    sb.from("user_roles").select("role, created_at").in("role", ["job_seeker", "employer"]).limit(20000).then((r: any) => r.data || []),
    count(sb.from("jobs").select("id", { count: "exact", head: true }).eq("is_active", true)),
    count(sb.from("jobs").select("id", { count: "exact", head: true }).eq("is_active", true).eq("is_featured", true)),
    count(sb.from("companies").select("id", { count: "exact", head: true }).not("name", "ilike", "%(Draft)%")),
    count(sb.from("companies").select("id", { count: "exact", head: true }).eq("is_verified", true).not("name", "ilike", "%(Draft)%")),
    count(sb.from("resumes").select("id", { count: "exact", head: true })),
    sb.from("paypal_orders").select("amount_cents, status, captured_at, environment").gte("created_at", monthStart).then((r: any) => r.data || []),
    sb.from("client_package_offers").select("id, expires_at").eq("status", "paid").then((r: any) => r.data || []),
    count(sb.from("subscriptions").select("id", { count: "exact", head: true }).eq("status", "active")),
    sb.from("client_package_offers").select("id, offer_expires_at").eq("status", "offered").then((r: any) => r.data || []),
    sb.from("invoices").select("id, status").not("status", "in", "(paid,void,draft)").then((r: any) => r.data || []),
    sb.from("site_banners").select("placement, starts_at, ends_at").eq("is_active", true).then((r: any) => r.data || []),
    count(sb.from("email_logs").select("id", { count: "exact", head: true }).in("template_slug", ["weekly-job-alert", "job-match", "weekly-digest"]).eq("status", "sent").gte("sent_at", since60)),
  ]);
  if (!apps) toast.error("Could not load applications");

  const revenueCents = (orders as any[])
    .filter((o) => o.environment !== "sandbox" && (o.captured_at || o.status === "COMPLETED") && (o.captured_at ?? "") >= monthStart.slice(0, 10))
    .reduce((s, o) => s + (o.amount_cents || 0), 0);
  const livePlacements = new Set(
    (banners as any[]).filter((b) => (!b.starts_at || b.starts_at <= nowIso) && (!b.ends_at || b.ends_at > nowIso)).map((b) => b.placement),
  );

  return {
    apps: apps || [],
    roles,
    liveJobs, featuredJobs, companies, verified, cvs,
    revenueCents,
    activePackages: (paidOffers as any[]).filter((o) => !o.expires_at || o.expires_at > nowIso).length + activeSubs,
    openQuotes: (offers as any[]).filter((o) => !o.offer_expires_at || o.offer_expires_at > nowIso).length,
    unpaidInvoices: (invoices as any[]).length,
    bannersLive: Math.min(livePlacements.size, BANNER_SPACES),
    alertEmails60,
  };
}

function Kpi({ label, value, note, to }: { label: string; value: string | number; note?: string; to: string }) {
  return (
    <Link to={to} className="flex flex-col gap-1 rounded-[18px] border border-border bg-white p-5 text-ink transition-[border-color,box-shadow] hover:border-[#CFCBC4] hover:shadow-[0_10px_24px_rgba(22,24,29,.07)]">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <strong className="font-display text-[32px] font-bold leading-tight tracking-[-0.8px] tabular-nums">{value}</strong>
      {note && <span className="text-[13px] text-ink-soft">{note}</span>}
    </Link>
  );
}

/** Monday 00:00 (local) of the week containing d. */
const weekStart = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

function SignupChart({ roles }: { roles: Data["roles"] }) {
  const weeks = useMemo(() => {
    const start = weekStart(new Date());
    const list = Array.from({ length: 12 }, (_, i) => {
      const s = new Date(start); s.setDate(s.getDate() - (11 - i) * 7);
      return { start: s, seekers: 0, employers: 0 };
    });
    const first = list[0].start.getTime();
    for (const r of roles) {
      const t = new Date(r.created_at).getTime();
      if (t < first) continue;
      const idx = Math.min(11, Math.floor((t - first) / (7 * DAY)));
      if (r.role === "job_seeker") list[idx].seekers++; else if (r.role === "employer") list[idx].employers++;
    }
    return list;
  }, [roles]);
  const [hover, setHover] = useState(11);
  const max = Math.max(4, ...weeks.map((w) => Math.max(w.seekers, w.employers)));
  const top = Math.ceil(max / 4) * 4;
  const label = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const totSeek = weeks.reduce((s, w) => s + w.seekers, 0);
  const totEmp = weeks.reduce((s, w) => s + w.employers, 0);
  const h = weeks[hover];

  return (
    <section aria-label="Sign-ups per week" className="rounded-[18px] border border-border bg-white p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="m-0 font-display text-xl font-bold tracking-[-0.4px]">Sign-ups per week</h2>
          <p className="m-0 mt-1 text-[13px] text-muted-foreground">Last 12 weeks · point at a week to see the numbers</p>
        </div>
        <div className="flex gap-4 text-[13px] text-ink-soft">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-ink" />Job seekers <strong className="text-ink">{totSeek}</strong></span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-red" />Employers <strong className="text-ink">{totEmp}</strong></span>
        </div>
      </div>
      <div className="relative h-[220px] pl-8">
        {[0, 1, 2, 3, 4].map((g) => (
          <div key={g} className="absolute left-8 right-0 border-t border-dashed border-border" style={{ bottom: `${(g / 4) * 100}%` }}>
            <span className="absolute -left-8 -top-2 w-6 text-right text-[11px] text-muted-foreground tabular-nums">{(top / 4) * g}</span>
          </div>
        ))}
        <div className="absolute inset-0 left-8 flex items-end gap-1 sm:gap-2">
          {weeks.map((w, i) => (
            <div
              key={i}
              tabIndex={0}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              aria-label={`Week of ${label(w.start)}: ${w.seekers} job seekers, ${w.employers} employers`}
              className={cn("relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-md outline-none", hover === i && "bg-[#F1EFEB]")}
            >
              <div className="w-[38%] max-w-[14px] rounded-t bg-ink transition-[height]" style={{ height: `${(w.seekers / top) * 100}%` }} />
              <div className="w-[38%] max-w-[14px] rounded-t bg-brand-red transition-[height]" style={{ height: `${(w.employers / top) * 100}%` }} />
              <span className="absolute -bottom-6 hidden text-[11px] text-muted-foreground sm:block">{i % 2 === 1 ? label(w.start) : ""}</span>
            </div>
          ))}
        </div>
      </div>
      <div role="status" className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl bg-paper px-4 py-3 text-[13px]">
        <strong>Week of {label(h.start)}</strong>
        <span className="flex items-center gap-1.5 text-ink-soft"><span className="h-2.5 w-2.5 rounded-sm bg-ink" />Job seekers <strong className="text-ink">{h.seekers}</strong></span>
        <span className="flex items-center gap-1.5 text-ink-soft"><span className="h-2.5 w-2.5 rounded-sm bg-brand-red" />Employers <strong className="text-ink">{h.employers}</strong></span>
      </div>
    </section>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState<Data | null>(null);
  const [period, setPeriod] = useState<7 | 30 | 90>(30);
  const [remind, setRemind] = useState<ReminderTarget[] | null>(null);

  useEffect(() => { loadData().then(setData).catch(() => toast.error("Could not load the overview")); }, []);

  const view = useMemo(() => {
    if (!data) return null;
    const now = Date.now();
    const inPeriod = (iso: string) => now - new Date(iso).getTime() <= period * DAY;
    const seekers = data.roles.filter((r) => r.role === "job_seeker");
    const employers = data.roles.filter((r) => r.role === "employer");
    const periodApps = data.apps.filter((a) => inPeriod(a.created_at));
    const viewedPct = data.apps.length ? Math.round((data.apps.filter(isViewed).length / data.apps.length) * 100) : 0;
    const stale = unreadByCompany(data.apps, 3);
    const staleCount = stale.reduce((s, c) => s + c.unread, 0);
    const byCompany = new Map<string, { id: string; name: string; apps: number; viewed: number }>();
    for (const a of periodApps) {
      if (!a.company_id) continue;
      const c = byCompany.get(a.company_id) ?? { id: a.company_id, name: a.company_name || "Unnamed", apps: 0, viewed: 0 };
      c.apps++; if (isViewed(a)) c.viewed++;
      byCompany.set(a.company_id, c);
    }
    const unreadAll = new Map(unreadByCompany(data.apps).map((u) => [u.companyId, u]));
    return {
      seekers: seekers.length, newSeekers: seekers.filter((r) => inPeriod(r.created_at)).length,
      employers: employers.length, newEmployers: employers.filter((r) => inPeriod(r.created_at)).length,
      periodApps: periodApps.length,
      last7: data.apps.filter((a) => now - new Date(a.created_at).getTime() <= 7 * DAY).length,
      viewedPct, stale, staleCount,
      topCompanies: [...byCompany.values()].sort((a, b) => b.apps - a.apps).slice(0, 6),
      unreadAll,
    };
  }, [data, period]);

  if (!data || !view) return <LoadingState />;

  const toVerify = data.companies - data.verified;
  const attention = [
    view.staleCount > 0 && {
      tone: "red", title: `${view.staleCount} ${view.staleCount === 1 ? "application" : "applications"} unread for 3+ days`,
      text: `${view.stale.length} ${view.stale.length === 1 ? "company has" : "companies have"} not opened them. Candidates wait with no answer.`,
      action: <button type="button" onClick={() => setRemind(view.stale)} className="font-semibold text-brand-red hover:text-brand-dark">Remind employers</button>,
    },
    toVerify > 0 && {
      tone: "amber", title: `${toVerify} ${toVerify === 1 ? "company" : "companies"} not verified`,
      text: `${data.verified} of ${data.companies} companies have the Verified badge.`,
      action: <Link to="/admin/companies" className="font-semibold">Review queue</Link>,
    },
    data.alertEmails60 === 0 && {
      tone: "red", title: "Job alert emails are not sending", text: "No job alert emails were sent in the last 60 days.",
      action: <Link to="/admin/emails" className="font-semibold">Open emails</Link>,
    },
    data.bannersLive === 0 && {
      tone: "amber", title: "No banner is live", text: `All ${BANNER_SPACES} banner spaces show nothing.`,
      action: <Link to="/admin/banners" className="font-semibold">Add a banner</Link>,
    },
  ].filter(Boolean) as { tone: string; title: string; text: string; action: React.ReactNode }[];

  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 pb-12 pt-7 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 font-display text-[34px] font-bold leading-none tracking-[-1px]">Overview</h1>
          <p className="m-0 mt-2 text-sm text-muted-foreground">{today} · figures for the last {period} days</p>
        </div>
        <div role="group" aria-label="Period" className="inline-flex rounded-[10px] border border-border bg-white p-0.5">
          {([7, 30, 90] as const).map((p) => (
            <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} className={cn("h-9 rounded-lg px-3.5 text-sm font-semibold", period === p ? "bg-ink text-white" : "text-ink-soft hover:text-ink")}>
              {p} days
            </button>
          ))}
        </div>
      </div>

      <section aria-label="Needs attention" className="rounded-[18px] border border-border bg-white p-6">
        <h2 className="m-0 mb-3 font-display text-xl font-bold tracking-[-0.4px]">Needs attention</h2>
        {attention.length ? (
          <div className="divide-y divide-border">
            {attention.map((a, i) => (
              <div key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3.5">
                <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px]", a.tone === "red" ? "bg-brand-red" : "bg-[#E9A23B]")} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <strong className="text-[15px]">{a.title}</strong>
                  <span className="text-[13px] text-ink-soft">{a.text}</span>
                </span>
                <span className="whitespace-nowrap text-sm">{a.action}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="m-0 text-sm text-ink-soft">Nothing needs your attention right now.</p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
        <Kpi to="/admin/users" label="Job seekers" value={view.seekers} note={`+${view.newSeekers} in the last ${period} days`} />
        <Kpi to="/admin/users" label="Employers" value={view.employers} note={`+${view.newEmployers} in the last ${period} days`} />
        <Kpi to="/admin/jobs" label="Live jobs" value={data.liveJobs} note={`${data.featuredJobs} featured`} />
        <Kpi to="/admin/applications" label={`Applications, ${period} days`} value={view.periodApps} note={`${view.last7} in the last 7 days`} />
        <Kpi to="/admin/applications" label="Seen by employer" value={`${view.viewedPct}%`} note="of all applications" />
        <Kpi to="/admin/companies" label="Companies" value={data.companies} note={`${data.verified} verified · ${toVerify} to review`} />
        <Kpi to="/admin/resume-builder" label="CVs built" value={data.cvs} note="with the CV builder" />
        <Kpi to="/admin/revenue" label="Revenue, this month" value={eur(data.revenueCents)} note="from PayPal" />
        <Kpi to="/admin/subscriptions" label="Active packages" value={data.activePackages} note="monthly and contracts" />
        <Kpi to="/admin/invoices" label="Unpaid invoices" value={data.unpaidInvoices} note={`and ${data.openQuotes} open ${data.openQuotes === 1 ? "quote" : "quotes"}`} />
        <Kpi to="/admin/banners" label="Banners live" value={data.bannersLive} note={`of ${BANNER_SPACES} spaces`} />
        <Kpi to="/admin/emails" label="Job alert emails, 60 days" value={data.alertEmails60} note="sent" />
      </div>

      <SignupChart roles={data.roles} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-label="Companies by applications" className="min-w-0 rounded-[18px] border border-border bg-white">
          <div className="flex items-center justify-between gap-3 px-6 pb-2 pt-5">
            <h2 className="m-0 font-display text-xl font-bold tracking-[-0.4px]">Most applied-to companies</h2>
            <Link to="/admin/applications" className="text-sm font-semibold">All applications →</Link>
          </div>
          {view.topCompanies.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-muted-foreground">
                    <th className="px-6 py-3 font-semibold">Company</th>
                    <th className="px-4 py-3 font-semibold">Applications</th>
                    <th className="px-4 py-3 font-semibold">Employer response</th>
                    <th className="px-6 py-3"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {view.topCompanies.map((c) => {
                    const unread = view.unreadAll.get(c.id);
                    return (
                      <tr key={c.id} className="border-t border-border">
                        <td className="px-6 py-3.5"><Link to={`/admin/applications?company=${c.id}`} className="font-semibold text-ink hover:text-brand-red">{c.name}</Link></td>
                        <td className="px-4 py-3.5 tabular-nums">{c.apps}</td>
                        <td className="px-4 py-3.5">
                          <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", c.viewed ? "bg-[#E9F6EE] text-[#1F6B3E]" : "bg-[#FCEDEE] text-[#A8141F]")}>{c.viewed} viewed</span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          {unread ? (
                            <button type="button" onClick={() => setRemind([unread])} className="font-semibold text-brand-red hover:text-brand-dark">Remind</button>
                          ) : <span className="text-muted-foreground">-</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="m-0 px-6 pb-6 text-sm text-ink-soft">No applications in the last {period} days.</p>
          )}
        </section>

        <section aria-label="Money" className="flex flex-col rounded-[18px] border border-border bg-white p-6">
          <h2 className="m-0 mb-2 font-display text-xl font-bold tracking-[-0.4px]">Money, this month</h2>
          {[
            ["Paid", eur(data.revenueCents)],
            ["Active packages", data.activePackages],
            ["Open quotes", data.openQuotes],
            ["Unpaid invoices", data.unpaidInvoices],
          ].map(([l, v]) => (
            <div key={l as string} className="flex items-center justify-between border-b border-border py-3 text-sm last:border-0">
              <span className="text-ink-soft">{l}</span>
              <strong className="font-display text-lg tabular-nums">{v}</strong>
            </div>
          ))}
          <Link to="/admin/subscriptions" className="mt-4 flex h-11 items-center justify-center rounded-[10px] bg-ink text-sm font-semibold text-white hover:text-white">
            Create an offer for a company
          </Link>
        </section>
      </div>

      <RemindEmployersDialog open={!!remind} onOpenChange={(o) => !o && setRemind(null)} targets={remind || []} />
    </div>
  );
}
