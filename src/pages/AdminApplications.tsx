import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FileText, Loader2, MoreHorizontal, Search, X } from "lucide-react";
import { toast } from "sonner";
import { LoadingState } from "@/components/admin/LoadingState";
import RemindEmployersDialog, { ReminderTarget } from "@/components/admin/RemindEmployersDialog";
import { AdminApplication, applicationStats, filterApplications, groupByApplicant, isViewed, loadAllApplications, unreadByCompany } from "@/lib/adminApplications";
import { downloadCsv, rowsToCsv } from "@/lib/applicationsCsv";
import { signDocumentPath } from "@/lib/documents";
import { cn } from "@/lib/utils";

const PAGE = 25;
const DAY = 86_400_000;
const STATUSES = ["applied", "viewed", "shortlisted", "interview", "rejected", "hired"];
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB") : "-");
const ago = (d: string) => {
  const ms = Date.now() - new Date(d).getTime();
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return "Just now";
  if (h < 24) return `${h} h ago`;
  const days = Math.floor(ms / DAY);
  return days === 1 ? "Yesterday" : `${days} days ago`;
};
const initials = (n?: string | null) => (n || "?").split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const TILE = [["#EAF1FB", "#1D4F91"], ["#FCEDEE", "#A8141F"], ["#FFF3DF", "#8A5300"], ["#E9F6EE", "#1F6B3E"], ["#EEF0F3", "#4A4F59"], ["#F3ECFA", "#5B2E8A"]];
const tile = (seed: string) => { let h = 0; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0; return TILE[h % TILE.length]; };
const STATUS_STYLE: Record<string, string> = {
  applied: "bg-[#EAF1FB] text-[#1D4F91]", viewed: "bg-[#EEF0F3] text-[#4A4F59]", shortlisted: "bg-[#FFF3DF] text-[#8A5300]",
  interview: "bg-[#F3ECFA] text-[#5B2E8A]", rejected: "bg-[#FCEDEE] text-[#A8141F]", hired: "bg-[#E9F6EE] text-[#1F6B3E]",
};
const statusLabel = (s: string) => (s === "applied" ? "New" : s.charAt(0).toUpperCase() + s.slice(1));

type View = "all" | "stale" | "today" | "shortlisted" | "hired";
type DateRange = "any" | "today" | "7" | "30" | "custom";

async function openResume(ref: string) {
  const win = window.open("", "_blank");
  try {
    const idx = ref.indexOf("/resumes/");
    const path = idx >= 0 ? ref.substring(idx + 9) : ref;
    let url: string;
    if (path.startsWith("resumes/")) {
      const { data, error } = await supabase.functions.invoke("r2-storage", { body: { action: "presign_get", key: path } });
      if (error || !data?.url) throw new Error(data?.error || "Could not open CV");
      url = data.url;
    } else {
      const { data, error } = await supabase.storage.from("resumes").createSignedUrl(path, 600);
      if (error || !data?.signedUrl) throw new Error("Could not open CV");
      url = data.signedUrl;
    }
    if (win) win.location.href = url; else window.location.href = url;
  } catch (e: any) {
    win?.close();
    toast.error(e.message || "Could not open CV");
  }
}

export default function AdminApplications() {
  const [params, setParams] = useSearchParams();
  const [apps, setApps] = useState<AdminApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(params.get("q") || "");
  const [range, setRange] = useState<DateRange>("any");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState<View>("all");
  const [grouped, setGrouped] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [remind, setRemind] = useState<ReminderTarget[] | null>(null);
  const [detail, setDetail] = useState<AdminApplication | null>(null);
  const [docs, setDocs] = useState<any[] | null>(null);
  const companyId = params.get("company") || "";
  const jobId = params.get("job") || "";

  useEffect(() => {
    loadAllApplications((f, t) => (supabase.rpc as any)("admin_list_applications").range(f, t)).then((all) => {
      if (!all) toast.error("Failed to load applications");
      setApps(all || []);
      setLoading(false);
    });
  }, []);

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    if (k === "company") p.delete("job");
    setParams(p, { replace: true });
  };

  useEffect(() => { setPage(0); setSelected(new Set()); }, [search, range, from, to, status, view, grouped, companyId, jobId]);

  const stats = useMemo(() => applicationStats(apps), [apps]);
  const now = Date.now();
  const dateBounds = useMemo(() => {
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const today = iso(new Date());
    if (range === "today") return { from: today, to: "" };
    if (range === "7") return { from: iso(new Date(now - 6 * DAY)), to: "" };
    if (range === "30") return { from: iso(new Date(now - 29 * DAY)), to: "" };
    if (range === "custom") return { from, to };
    return { from: "", to: "" };
  }, [range, from, to, now]);

  const viewFilter = (a: AdminApplication) => {
    if (view === "stale") return !isViewed(a) && now - new Date(a.created_at).getTime() > 3 * DAY;
    if (view === "today") return new Date(a.created_at).toDateString() === new Date().toDateString();
    if (view === "shortlisted") return a.status === "shortlisted";
    if (view === "hired") return a.status === "hired";
    return true;
  };
  const viewCounts = useMemo(() => ({
    all: apps.length,
    stale: stats.staleUnviewed,
    today: stats.today,
    shortlisted: apps.filter((a) => a.status === "shortlisted").length,
    hired: apps.filter((a) => a.status === "hired").length,
  }), [apps, stats]);

  const filtered = useMemo(
    () => filterApplications(apps, { search, from: dateBounds.from, to: dateBounds.to, companyId, jobId, status }).filter(viewFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apps, search, dateBounds, companyId, jobId, status, view],
  );
  const groups = useMemo(() => (grouped ? groupByApplicant(filtered) : []), [grouped, filtered]);
  const companies = useMemo(() => [...new Map(apps.filter((a) => a.company_id).map((a) => [a.company_id!, a.company_name || "Unnamed"])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [apps]);
  const jobName = jobId ? apps.find((a) => a.job_id === jobId)?.job_title : null;
  const totalRows = grouped ? groups.length : filtered.length;
  const pages = Math.max(1, Math.ceil(totalRows / PAGE));
  const applicantTotals = useMemo(() => { const m = new Map<string, number>(); apps.forEach((a) => m.set(a.applicant_id, (m.get(a.applicant_id) || 0) + 1)); return m; }, [apps]);
  const pageRows = filtered.slice(page * PAGE, (page + 1) * PAGE);
  const selectedApps = filtered.filter((a) => selected.has(a.id));

  const openDetail = async (a: AdminApplication) => {
    setDetail(a); setDocs(null);
    const { data, error } = await (supabase.rpc as any)("admin_application_documents", { _application_id: a.id });
    setDocs(error ? [] : data || []);
  };

  const exportCsv = (rowsIn: AdminApplication[] = filtered) => {
    const rows: unknown[][] = grouped && rowsIn === filtered
      ? [["Name", "Email", "Phone", "Applications", "Jobs"], ...groups.map((g) => [g.name, g.email, g.phone, g.count, g.jobs.map((j) => `${j.title} (${j.company})`).join(" | ")])]
      : [["Name", "Email", "Phone", "Job", "Company", "Applied", "Status", "Viewed by employer", "Viewed on", "AI match"],
         ...rowsIn.map((a) => [a.applicant_name, a.applicant_email, a.applicant_phone, a.job_title, a.company_name, a.created_at.slice(0, 10), a.status, isViewed(a) ? "yes" : "no", a.viewed_at?.slice(0, 10) ?? "", a.ai_match_score ?? ""])];
    downloadCsv(rowsToCsv(rows), `applications-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const remindFor = (list: AdminApplication[]) => {
    const targets = unreadByCompany(list);
    if (!targets.length) { toast.info("Every selected application has already been opened by the employer."); return; }
    setRemind(targets);
  };

  const toggle = (id: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOnPage = pageRows.length > 0 && pageRows.every((a) => selected.has(a.id));

  if (loading) return <LoadingState />;

  const employerCell = (a: AdminApplication) => {
    if (isViewed(a)) return <span className="text-[#1F6B3E]">Seen{a.viewed_at ? ` · ${fmt(a.viewed_at)}` : ""}</span>;
    const days = Math.floor((now - new Date(a.created_at).getTime()) / DAY);
    return <span className={days >= 3 ? "font-semibold text-brand-red" : "text-ink-soft"}>Not seen{days >= 1 ? ` · ${days} ${days === 1 ? "day" : "days"}` : ""}</span>;
  };

  const VIEWS: [View, string][] = [["all", "All"], ["stale", "Unread 3+ days"], ["today", "Today"], ["shortlisted", "Shortlisted"], ["hired", "Hired"]];
  const selectCls = "h-10 rounded-[10px] border border-border bg-white px-3 text-sm";

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5 px-4 pb-12 pt-7 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 font-display text-[34px] font-bold leading-none tracking-[-1px]">Applications</h1>
          <p className="m-0 mt-2 text-sm text-muted-foreground">Every application across all companies. {stats.uniqueApplicants} people have applied {stats.total} times.</p>
        </div>
        <Button variant="outline" className="h-10 rounded-[10px] border-ink font-semibold" onClick={() => exportCsv()}>Export CSV</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([["Today", stats.today], ["Last 7 days", stats.last7], ["Last 30 days", stats.last30], ["Unread for 3+ days", stats.staleUnviewed]] as [string, number][]).map(([l, v], i) => (
          <button key={l} type="button" onClick={() => { if (i === 0) setView("today"); if (i === 1) { setView("all"); setRange("7"); } if (i === 2) { setView("all"); setRange("30"); } if (i === 3) setView("stale"); }}
            className="flex flex-col gap-1 rounded-[18px] border border-border bg-white p-5 text-left hover:border-[#CFCBC4]">
            <span className="text-[13px] text-muted-foreground">{l}</span>
            <strong className={cn("font-display text-[32px] font-bold leading-tight tracking-[-0.8px] tabular-nums", i === 3 && v > 0 && "text-brand-red")}>{v}</strong>
          </button>
        ))}
      </div>

      <section className="min-w-0 rounded-[18px] border border-border bg-white">
        <nav aria-label="Saved views" className="flex gap-1 overflow-x-auto border-b border-border px-4 pt-3 [scrollbar-width:none]">
          {VIEWS.map(([k, l]) => (
            <button key={k} type="button" aria-current={view === k ? "true" : undefined} onClick={() => setView(k)}
              className={cn("-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 pb-3 pt-1 text-sm font-semibold", view === k ? "border-brand-red text-ink" : "border-transparent text-ink-soft hover:text-ink")}>
              {l}
              <span className={cn("rounded-md px-1.5 py-0.5 text-xs", view === k ? "bg-ink text-white" : "bg-[#F1EFEB] text-ink-soft")}>{viewCounts[k]}</span>
            </button>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2.5 border-b border-border px-4 py-3">
          <label className="flex h-10 min-w-[220px] flex-[1_1_240px] items-center gap-2 rounded-[10px] border border-border px-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="sr-only">Search</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, email or job" className="w-full border-0 bg-transparent text-sm outline-none" />
          </label>
          <label><span className="sr-only">Company</span>
            <select className={cn(selectCls, "max-w-[220px]")} value={companyId} onChange={(e) => setParam("company", e.target.value)}>
              <option value="">All companies</option>
              {companies.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
            </select>
          </label>
          <label><span className="sr-only">Status</span>
            <select className={selectCls} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
          </label>
          <label><span className="sr-only">Date</span>
            <select className={selectCls} value={range} onChange={(e) => setRange(e.target.value as DateRange)}>
              <option value="any">Any date</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="custom">Custom range</option>
            </select>
          </label>
          {range === "custom" && (
            <>
              <input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className={selectCls} />
              <input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className={selectCls} />
            </>
          )}
          <label className="flex items-center gap-2 text-sm text-ink-soft"><Checkbox checked={grouped} onCheckedChange={(v) => setGrouped(!!v)} />Group by person</label>
          {jobId && (
            <button type="button" onClick={() => setParam("job", "")} className="flex h-8 items-center gap-1.5 rounded-full bg-[#F1EFEB] px-3 text-xs font-semibold">
              Job: {jobName || "selected"} <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {!grouped && selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b border-border bg-paper px-4 py-2.5 text-sm">
            <strong>{selected.size} selected</strong>
            <Button size="sm" className="h-9 rounded-[10px] bg-brand-red hover:bg-brand-dark" onClick={() => remindFor(selectedApps)}>Remind their employers</Button>
            <Button size="sm" variant="outline" className="h-9 rounded-[10px]" onClick={() => exportCsv(selectedApps)}>Export</Button>
            <button type="button" className="ml-auto text-sm text-ink-soft hover:text-ink" onClick={() => setSelected(new Set())}>Clear</button>
          </div>
        )}

        <div className="overflow-x-auto">
          {grouped ? (
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="text-left text-[13px] text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Applicant</th><th className="px-4 py-3 font-semibold">Phone</th><th className="px-4 py-3 font-semibold">Applications</th><th className="px-4 py-3 font-semibold">Jobs applied to</th><th className="px-4 py-3 font-semibold">Latest</th>
              </tr></thead>
              <tbody>
                {groups.slice(page * PAGE, (page + 1) * PAGE).map((g) => (
                  <tr key={g.applicant_id} className="cursor-pointer border-t border-border hover:bg-paper" onClick={() => openDetail(g.apps[0])}>
                    <td className="px-4 py-3.5"><div className="font-semibold">{g.name || "-"}</div><div className="text-xs text-muted-foreground">{g.email}</div></td>
                    <td className="px-4 py-3.5">{g.phone || "-"}</td>
                    <td className="px-4 py-3.5"><span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", g.count > 1 ? "bg-ink text-white" : "bg-[#F1EFEB]")}>{g.count}</span></td>
                    <td className="max-w-md px-4 py-3.5">{g.jobs.map((j, i) => <div key={i}>{j.title} <span className="text-muted-foreground">· {j.company}</span></div>)}</td>
                    <td className="px-4 py-3.5">{fmt(g.latest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[920px] text-sm">
              <thead><tr className="text-left text-[13px] text-muted-foreground">
                <th className="w-10 px-4 py-3"><Checkbox aria-label="Select page" checked={allOnPage} onCheckedChange={(v) => setSelected((cur) => { const n = new Set(cur); pageRows.forEach((a) => (v ? n.add(a.id) : n.delete(a.id))); return n; })} /></th>
                <th className="px-4 py-3 font-semibold">Applicant</th><th className="px-4 py-3 font-semibold">Job and company</th><th className="px-4 py-3 font-semibold">Applied</th>
                <th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 font-semibold">Employer</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {pageRows.map((a) => {
                  const [bg, fg] = tile(a.applicant_name || a.applicant_email || a.id);
                  return (
                    <tr key={a.id} className={cn("cursor-pointer border-t border-border hover:bg-paper", selected.has(a.id) && "bg-[#FFFDF7]")}
                      onClick={(e) => { if ((e.target as HTMLElement).closest("a,button,[role=checkbox],label")) return; openDetail(a); }}>
                      <td className="px-4 py-3"><Checkbox aria-label={`Select ${a.applicant_name || a.applicant_email}`} checked={selected.has(a.id)} onCheckedChange={() => toggle(a.id)} /></td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-3">
                          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ background: bg, color: fg }}>{initials(a.applicant_name || a.applicant_email)}</span>
                          <span className="flex min-w-0 flex-col"><strong className="truncate">{a.applicant_name || "-"}</strong><span className="truncate text-xs text-muted-foreground">{a.applicant_email}</span></span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex flex-col">
                          {a.job_slug ? <Link to={`/jobs/${a.job_slug}`} target="_blank" className="font-semibold">{a.job_title}</Link> : <span className="font-semibold">{a.job_title || "-"}</span>}
                          <span className="text-xs text-muted-foreground">{a.company_name || "-"}</span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3" title={fmt(a.created_at)}>{ago(a.created_at)}</td>
                      <td className="px-4 py-3"><span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", STATUS_STYLE[a.status] || "bg-[#F1EFEB]")}>{statusLabel(a.status)}</span></td>
                      <td className="whitespace-nowrap px-4 py-3">{employerCell(a)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {a.resume_url && <button type="button" onClick={() => openResume(a.resume_url!)} className="mr-3 font-semibold text-brand-red hover:text-brand-dark">CV</button>}
                        <DropdownMenu>
                          <DropdownMenuTrigger aria-label={`More actions for ${a.applicant_name || a.applicant_email}`} className="rounded-md p-1 text-ink-soft hover:bg-[#F1EFEB]"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openDetail(a)}>View details</DropdownMenuItem>
                            {!isViewed(a) && a.company_id && <DropdownMenuItem onClick={() => remindFor([a])}>Remind the employer</DropdownMenuItem>}
                            {a.company_id && <DropdownMenuItem onClick={() => setParam("company", a.company_id!)}>All applications to {a.company_name}</DropdownMenuItem>}
                            {a.job_id && <DropdownMenuItem onClick={() => setParam("job", a.job_id!)}>All applications to this job</DropdownMenuItem>}
                            {a.company_slug && <DropdownMenuItem asChild><Link to={`/companies/${a.company_slug}`} target="_blank">Open company page</Link></DropdownMenuItem>}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {totalRows === 0 && <p className="m-0 px-4 py-10 text-center text-sm text-ink-soft">No applications match these filters.</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm">
          <span className="text-ink-soft">{totalRows ? `${page * PAGE + 1}–${Math.min((page + 1) * PAGE, totalRows)} of ${totalRows}` : "0 results"}{grouped ? " people" : ""}</span>
          <span className="flex gap-4">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="font-semibold text-brand-red disabled:text-muted-foreground">← Previous</button>
            <button type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} className="font-semibold text-brand-red disabled:text-muted-foreground">Next →</button>
          </span>
        </div>
      </section>

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {detail && (
            <>
              <SheetHeader><SheetTitle>{detail.applicant_name || detail.applicant_email}</SheetTitle></SheetHeader>
              <div className="mt-4 space-y-5 text-sm">
                <section className="grid grid-cols-2 gap-2">
                  <div><div className="text-muted-foreground">Email</div>{detail.applicant_email}</div>
                  <div><div className="text-muted-foreground">Phone</div>{detail.applicant_phone || "-"}</div>
                  <div><div className="text-muted-foreground">Location</div>{detail.applicant_location || "-"}</div>
                  <div><div className="text-muted-foreground">LinkedIn</div>{detail.applicant_linkedin ? <a href={detail.applicant_linkedin} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Profile</a> : "-"}</div>
                  <div><div className="text-muted-foreground">Signed up</div>{fmt(detail.applicant_signed_up)}</div>
                  <div><div className="text-muted-foreground">Total applications</div>{applicantTotals.get(detail.applicant_id) || 0}</div>
                </section>
                <section className="rounded-md border p-3">
                  <div className="font-medium">{detail.job_title} · {detail.company_name}</div>
                  <div className="text-muted-foreground">Applied {fmt(detail.created_at)} · <span className="capitalize">{detail.status}</span> · Viewed: {isViewed(detail) ? `yes ${detail.viewed_at ? fmt(detail.viewed_at) : ""}` : "no"}{detail.ai_match_score != null && ` · AI match ${Math.round(Number(detail.ai_match_score))}%`}</div>
                  {detail.resume_url && <Button size="sm" variant="outline" className="mt-2" onClick={() => openResume(detail.resume_url!)}><FileText className="mr-2 h-4 w-4" />Open CV</Button>}
                </section>
                <section><h3 className="mb-1 font-semibold">Cover letter</h3><p className="whitespace-pre-wrap text-muted-foreground">{detail.cover_letter || "-"}</p></section>
                <section><h3 className="mb-1 font-semibold">Attached documents</h3>
                  {docs === null ? <Loader2 className="h-4 w-4 animate-spin" /> : docs.length === 0 ? <p className="text-muted-foreground">None</p> :
                    docs.map((d) => (
                      <Button key={d.id} variant="link" className="h-auto p-0 block" onClick={async () => { try { window.open(await signDocumentPath(d.file_path), "_blank"); } catch (e: any) { toast.error(e.message); } }}>
                        {d.title || d.file_name} <span className="text-muted-foreground">({String(d.doc_type).replace("_", " ")})</span>
                      </Button>
                    ))}
                </section>
                <section><h3 className="mb-1 font-semibold">Employer notes</h3><p className="whitespace-pre-wrap text-muted-foreground">{detail.notes || "-"}</p></section>
                <section><h3 className="mb-1 font-semibold">Extracted data</h3>
                  {detail.extracted_data ? <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(detail.extracted_data, null, 2)}</pre> : <p className="text-muted-foreground">—</p>}
                </section>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <RemindEmployersDialog open={!!remind} onOpenChange={(o) => !o && setRemind(null)} targets={remind || []} />
    </div>
  );
}
