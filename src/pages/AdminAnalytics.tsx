import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { downloadCsv } from "@/lib/adminFiles";
import { cn } from "@/lib/utils";
import { AdminPage, PageHeader, StatGrid, StatCard, Card, CardHead, Empty, Seg, Tag, btn, fmtDay } from "@/components/admin/ui";

type Period = "30" | "90" | "365";
type Row = { name: string; n: number };
interface Data {
  days: number;
  views_since: string | null;
  totals: Record<string, number>;
  signups: { week: string; seekers: number; employers: number }[];
  by_field: Row[];
  by_city: Row[];
  top_pages: { type: "job" | "company"; id: string; title: string; slug: string | null; n: number }[];
}

const PERIOD_LABEL: Record<Period, string> = { "30": "30 days", "90": "90 days", "365": "12 months" };
const fmt = (n?: number) => (n ?? 0).toLocaleString("en-US");

function change(now: number, before: number) {
  if (before < 10) return null; // too few to compare fairly
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% vs previous`;
}

// Same city written two ways ("Tiranë", "Tirana") counts once.
const CITY_ALIAS: Record<string, string> = { "tiranë": "Tirana", tirane: "Tirana", "durrës": "Durrës", durres: "Durrës", "vlorë": "Vlorë", vlore: "Vlorë", "shkodër": "Shkodër", shkoder: "Shkodër", "sarandë": "Sarandë", sarande: "Sarandë", "korçë": "Korçë", korce: "Korçë" };
function mergeCities(rows: Row[]) {
  const m = new Map<string, number>();
  rows.forEach((r) => { const k = CITY_ALIAS[r.name.toLowerCase()] ?? r.name; m.set(k, (m.get(k) ?? 0) + r.n); });
  return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
}

function Bars({ rows, tone = "red" }: { rows: Row[]; tone?: "red" | "ink" }) {
  if (!rows.length) return <Empty title="No data in this period" />;
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <ul className="space-y-3 p-5">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="mb-1 flex justify-between text-sm"><span className="truncate text-ink">{r.name}</span><strong className="pl-3 text-ink">{fmt(r.n)}</strong></div>
          <div className="h-2 rounded-full bg-[#F1EFEB]"><div className={cn("h-2 rounded-full", tone === "red" ? "bg-brand-red" : "bg-ink")} style={{ width: `${Math.max(3, (r.n / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

const PLACEMENTS: Record<string, string> = {
  footer_card: "Footer card", footer_link: "Footer link", footer_icon: "Footer icon", jobs_sidebar: "Jobs list sidebar",
  job_sidebar: "Job page sidebar", job_form_side: "Job page, next to the form", blog_sidebar: "Blog post sidebar",
  blog_share: "Blog post share button", checkout_share: "Job checkout share", card: "Facebook card", other: "Other links",
  fb_box: "Email Facebook box", footer: "Email footer icon", link: "Direct link",
};
const EMAILS: Record<string, string> = {
  auth_confirm: "New confirmation link", auth_reset: "Password reset", signup_confirm: "Sign-up confirmation", candidate_outreach: "Employer message to candidate",
};
const label = (map: Record<string, string>, k: string) => map[k] ?? k.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());

type Click = { source: string; kind: string; placement: string; email?: string };
function FacebookClicks({ days }: { days: number }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-fb-clicks", days],
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86400_000).toISOString();
      const out: Click[] = [];
      for (let from = 0; from < 20000; from += 1000) {
        const { data, error } = await supabase.from("analytics").select("event_data")
          .eq("event_type", "social_click").gte("created_at", since).range(from, from + 999);
        if (error) throw error;
        (data ?? []).forEach((r: any) => out.push((r.event_data ?? {}) as Click));
        if (!data || data.length < 1000) break;
      }
      return out;
    },
  });
  const count = (rows: Click[], key: (c: Click) => string | undefined, map: Record<string, string>): Row[] => {
    const m = new Map<string, number>();
    rows.forEach((c) => { const k = key(c); if (k) m.set(k, (m.get(k) ?? 0) + 1); });
    return [...m.entries()].map(([k, n]) => ({ name: label(map, k), n })).sort((a, b) => b.n - a.n);
  };
  const rows = data ?? [];
  const follows = rows.filter((c) => c.kind !== "share");
  const web = follows.filter((c) => c.source !== "email");
  const mail = follows.filter((c) => c.source === "email");
  const shares = rows.filter((c) => c.kind === "share");
  return (
    <Card>
      <CardHead title="Facebook clicks" right={<span className="text-xs text-muted-foreground">clicks on links to the jobs.al Facebook page, counted since 30 Dec 2026</span>} />
      {error ? <Empty title="Could not load clicks">{(error as Error).message}</Empty> : isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading…</p> : !rows.length ? <Empty title="No Facebook clicks in this period yet" /> : (
        <>
          <div className="grid grid-cols-2 gap-3 border-b border-border p-5 sm:grid-cols-4">
            {[["Follow clicks", follows.length], ["From the website", web.length], ["From emails", mail.length], ["Shares", shares.length]].map(([l, n]) => (
              <div key={l as string} className="rounded-xl bg-[#F7F6F3] px-4 py-3"><div className="text-xs text-muted-foreground">{l}</div><div className="font-display text-2xl font-extrabold text-ink">{fmt(n as number)}</div></div>
            ))}
          </div>
          <div className="grid gap-0 lg:grid-cols-2">
            <div><p className="px-5 pt-4 text-sm font-semibold text-ink">Website, by place on the page</p><Bars rows={count(web, (c) => c.placement, PLACEMENTS).slice(0, 8)} /></div>
            <div><p className="px-5 pt-4 text-sm font-semibold text-ink">Emails, by email</p><Bars rows={count(mail, (c) => c.email || "unknown", EMAILS).slice(0, 8)} tone="ink" /></div>
          </div>
        </>
      )}
    </Card>
  );
}

// Weeks (or months) with no sign-ups are missing from the data; show them as zero.
function fillGaps(rows: Data["signups"], monthly: boolean) {
  if (rows.length < 2) return rows;
  const byKey = new Map(rows.map((r) => [r.week, r]));
  const out: Data["signups"] = [];
  const d = new Date(rows[0].week + "T00:00:00Z");
  const end = new Date(rows[rows.length - 1].week + "T00:00:00Z");
  while (d <= end && out.length < 120) {
    const k = d.toISOString().slice(0, 10);
    out.push(byKey.get(k) ?? { week: k, seekers: 0, employers: 0 });
    if (monthly) d.setUTCMonth(d.getUTCMonth() + 1); else d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

function SignupChart({ rows: raw, monthly }: { rows: Data["signups"]; monthly: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const rows = useMemo(() => fillGaps(raw, monthly), [raw, monthly]);
  if (!rows.length) return <Empty title="No sign-ups in this period" />;
  const W = 760, H = 240, L = 36, R = 12, T = 14, B = 30;
  const max = Math.max(4, ...rows.map((r) => r.seekers + r.employers));
  const step = rows.length > 1 ? (W - L - R) / (rows.length - 1) : 0;
  const x = (i: number) => (rows.length > 1 ? L + i * step : (W - L - R) / 2 + L);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const line = (k: "seekers" | "employers") => rows.map((r, i) => `${i ? "L" : "M"}${x(i)},${y(r[k])}`).join(" ");
  const area = `${line("seekers")} L${x(rows.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const label = (w: string) => new Date(w).toLocaleDateString("en-GB", monthly ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
  const ticks = [0, Math.round(max / 2), max];
  const every = Math.ceil(rows.length / 7);
  const h = hover !== null ? rows[hover] : null;

  return (
    <div className="relative px-3 pb-4 pt-2 sm:px-5">
      <div className="mb-2 flex gap-4 text-[13px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-brand-red" />Job seekers</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-ink" />Employers</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.max(0, Math.min(rows.length - 1, Math.round(step ? (px - L) / step : 0))));
        }}>
        {ticks.map((t) => (
          <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#ECEAE6" /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8A8F98">{t}</text></g>
        ))}
        <path d={area} fill="#CF1F2A" opacity="0.07" />
        <path d={line("seekers")} fill="none" stroke="#CF1F2A" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={line("employers")} fill="none" stroke="#16181D" strokeWidth="2" strokeLinejoin="round" />
        {rows.map((r, i) => (i % every === 0 || i === rows.length - 1) && (
          <text key={r.week} x={x(i)} y={H - 8} textAnchor={i === rows.length - 1 && rows.length > 1 ? "end" : i === 0 && rows.length > 1 ? "start" : "middle"} fontSize="11" fill="#8A8F98">{label(r.week)}</text>
        ))}
        {hover !== null && h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} stroke="#CFCBC4" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(h.seekers)} r="4.5" fill="#fff" stroke="#CF1F2A" strokeWidth="2.5" />
            <circle cx={x(hover)} cy={y(h.employers)} r="4" fill="#fff" stroke="#16181D" strokeWidth="2" />
          </g>
        )}
      </svg>
      {hover !== null && h && (
        <div className="pointer-events-none absolute top-0 z-10 min-w-[160px] rounded-xl bg-ink px-3 py-2.5 text-[13px] text-white shadow-lg"
          style={{ left: `clamp(8px, calc(${(x(hover) / W) * 100}% - 80px), calc(100% - 172px))` }}>
          <div className="mb-1 font-semibold">{monthly ? label(h.week) : `Week of ${label(h.week)}`}</div>
          <div className="flex justify-between gap-4"><span className="text-white/70">Job seekers</span><b>{h.seekers}</b></div>
          <div className="flex justify-between gap-4"><span className="text-white/70">Employers</span><b>{h.employers}</b></div>
          <div className="mt-1 flex justify-between gap-4 border-t border-white/15 pt-1"><span className="text-white/70">Total</span><b>{h.seekers + h.employers}</b></div>
        </div>
      )}
    </div>
  );
}

export default function AdminAnalytics() {
  const [period, setPeriod] = useState<Period>("90");
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-analytics", period],
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("admin_analytics", { _days: Number(period) });
      if (error) throw error;
      return data as Data;
    },
  });

  const t = data?.totals ?? {};
  const cities = useMemo(() => mergeCities(data?.by_city ?? []).slice(0, 6), [data]);
  const fields = (data?.by_field ?? []).slice(0, 6);
  const viewsSince = data?.views_since ? new Date(data.views_since) : null;
  const viewsPartial = viewsSince && viewsSince.getTime() > Date.now() - Number(period) * 86400_000;
  const funnel = [
    { label: "Looked at a job", n: t.job_viewers ?? 0, hint: "different visitors" },
    { label: "Sent an application", n: t.applicants ?? 0, hint: "different job seekers" },
  ];
  const fMax = Math.max(1, ...funnel.map((f) => f.n));

  const exportCsv = () => {
    if (!data) return;
    downloadCsv(`jobsal-analytics-${PERIOD_LABEL[period].replace(" ", "-")}.csv`, [
      ["Period", "Job seekers", "Employers"],
      ...data.signups.map((s) => [s.week, s.seekers, s.employers]),
      [],
      ["Applications by field", "Count"], ...fields.map((r) => [r.name, r.n]),
      [],
      ["Jobs by city", "Count"], ...cities.map((r) => [r.name, r.n]),
    ] as any);
  };

  return (
    <AdminPage>
      <PageHeader title="Analytics" sub={`How jobs.al is growing. Figures for the last ${PERIOD_LABEL[period]}.`}
        actions={<>
          <Seg value={period} onChange={setPeriod} options={(["30", "90", "365"] as Period[]).map((k) => ({ key: k, label: PERIOD_LABEL[k] }))} />
          <button type="button" className={btn} onClick={exportCsv} disabled={!data}><Download className="h-4 w-4" />Export CSV</button>
        </>} />

      {error ? <Card><Empty title="Could not load analytics">{(error as Error).message}</Empty></Card> : (
        <>
          <StatGrid>
            <StatCard label="Job page views" value={isLoading ? "·" : fmt(t.job_views)} hint={change(t.job_views, t.job_views_prev) ?? (viewsSince ? `counted since ${fmtDay(data?.views_since)}` : "")} />
            <StatCard label="New job seekers" value={isLoading ? "·" : fmt(t.seekers)} hint={change(t.seekers, t.seekers_prev) ?? `${fmt(t.employers)} new employers`} to="/admin/users" />
            <StatCard label="Jobs posted" value={isLoading ? "·" : fmt(t.jobs)} hint={change(t.jobs, t.jobs_prev) ?? ""} to="/admin/jobs" />
            <StatCard label="Applications" value={isLoading ? "·" : fmt(t.applications)} hint={t.jobs ? `${(t.applications / t.jobs).toFixed(1)} per job posted` : change(t.applications, t.applications_prev) ?? ""} to="/admin/applications" />
          </StatGrid>

          <Card>
            <CardHead title={period === "365" ? "Sign-ups per month" : "Sign-ups per week"} />
            {isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading…</p> : <SignupChart rows={data?.signups ?? []} monthly={period === "365"} />}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHead title="Applications by field" />{isLoading ? null : <Bars rows={fields} />}</Card>
            <Card><CardHead title="Jobs posted by city" />{isLoading ? null : <Bars rows={cities} tone="ink" />}</Card>
          </div>

          <FacebookClicks days={Number(period)} />

          <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <Card>
              <CardHead title="Most viewed pages" right={viewsPartial ? <span className="text-xs text-muted-foreground">views counted since {fmtDay(data?.views_since)}</span> : undefined} />
              {!data?.top_pages.length ? <Empty title="No views in this period" /> : (
                <ul>
                  {data.top_pages.map((p, i) => (
                    <li key={p.id} className="flex items-center gap-3 border-t border-border px-5 py-3 text-sm first:border-t-0">
                      <span className="w-5 text-muted-foreground">{i + 1}</span>
                      <a href={p.slug ? `/${p.type === "job" ? "jobs" : "companies"}/${p.slug}` : undefined} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium text-ink hover:underline">{p.title}</a>
                      <Tag tone={p.type === "job" ? "blue" : "purple"}>{p.type === "job" ? "Job" : "Company"}</Tag>
                      <strong className="w-14 text-right text-ink">{fmt(p.n)}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardHead title="From visit to application" />
              <div className="space-y-4 p-5">
                {funnel.map((f) => (
                  <div key={f.label}>
                    <div className="mb-1 flex items-baseline justify-between text-sm"><span className="text-ink">{f.label} <span className="text-muted-foreground">({f.hint})</span></span><strong className="text-ink">{fmt(f.n)}</strong></div>
                    <div className="h-3 rounded-full bg-[#F1EFEB]"><div className="h-3 rounded-full bg-brand-red" style={{ width: `${Math.max(2, (f.n / fMax) * 100)}%` }} /></div>
                  </div>
                ))}
                {funnel[0].n > 0 && <p className="text-[13px] text-muted-foreground">{((funnel[1].n / funnel[0].n) * 100).toFixed(1)}% of visitors who opened a job went on to apply.</p>}
              </div>
            </Card>
          </div>
        </>
      )}
    </AdminPage>
  );
}
