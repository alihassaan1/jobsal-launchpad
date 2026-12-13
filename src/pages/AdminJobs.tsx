import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Search, Star, Pause, Play, Trash2, X, MoreHorizontal, ExternalLink, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { downloadCsv } from "@/lib/adminFiles";
import {
  AdminPage, PageHeader, StatGrid, StatCard, Card, Tabs, FilterBar, Tag, Empty, Pager, BulkBar,
  th, td, tableCls, theadCls, trCls, inputCls, btn, bulkBtn, ago, fmtDay,
} from "@/components/admin/ui";
import { cn } from "@/lib/utils";

type Job = {
  id: string; title: string; slug: string | null; category: string | null; location: string | null; is_remote: boolean | null;
  is_active: boolean | null; is_featured: boolean | null; created_at: string; application_deadline: string | null; payment_status: string | null;
  company_id: string | null; companies: { name: string } | null;
};
type View = "live" | "featured" | "ending" | "off" | "all";
const PAGE = 25;
const WEEK = 7 * 864e5;

export default function AdminJobs() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const [view, setView] = useState<View>(params.get("q") ? "all" : "live");
  const [field, setField] = useState("any");
  const [city, setCity] = useState("any");
  const [company, setCompany] = useState("any");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<Job[] | null>(null);

  useEffect(() => { const q = params.get("q"); if (q !== null) { setSearch(q); setView("all"); } }, [params]);
  useEffect(() => setPage(1), [search, view, field, city, company]);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-jobs"],
    queryFn: async () => {
      const [jobs, counts, listings, recent] = await Promise.all([
        supabase.from("jobs").select("id, title, slug, category, location, is_remote, is_active, is_featured, created_at, application_deadline, payment_status, company_id, companies(name)").order("created_at", { ascending: false }).limit(5000),
        (supabase.rpc as any)("admin_application_counts"),
        supabase.from("job_listings").select("job_id, ends_at").not("ends_at", "is", null),
        supabase.from("applications").select("id, created_at", { count: "exact", head: false }).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).limit(5000),
      ]);
      if (jobs.error) throw jobs.error;
      const apps: Record<string, number> = {};
      (counts.data || []).forEach((r: any) => { if (r.job_id) apps[r.job_id] = Number(r.total); });
      const ends: Record<string, string> = {};
      (listings.data || []).forEach((l: any) => { if (!ends[l.job_id] || l.ends_at > ends[l.job_id]) ends[l.job_id] = l.ends_at; });
      const rec = (recent.data || []) as { created_at: string }[];
      return { jobs: (jobs.data || []) as unknown as Job[], apps, ends, apps30: rec.length, apps7: rec.filter((a) => Date.parse(a.created_at) >= Date.now() - WEEK).length };
    },
  });
  const jobs = data?.jobs ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-jobs"] });

  const endOf = (j: Job) => {
    const e = [data?.ends[j.id], j.application_deadline].filter(Boolean).map((v) => Date.parse(v!)).filter((n) => !Number.isNaN(n));
    return e.length ? Math.min(...e) : null;
  };
  const isEnding = (j: Job) => { const e = endOf(j); return !!j.is_active && e !== null && e >= Date.now() && e - Date.now() <= WEEK; };

  const fields = useMemo(() => [...new Set(jobs.map((j) => j.category).filter(Boolean) as string[])].sort(), [jobs]);
  const cities = useMemo(() => [...new Set(jobs.map((j) => (j.is_remote ? "Remote" : (j.location || "").split(",")[0].trim())).filter(Boolean))].sort(), [jobs]);
  const companies = useMemo(() => {
    const m = new Map<string, string>();
    jobs.forEach((j) => j.company_id && j.companies?.name && m.set(j.company_id, j.companies.name));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [jobs]);

  const counts = {
    live: jobs.filter((j) => j.is_active).length, featured: jobs.filter((j) => j.is_active && j.is_featured).length,
    ending: jobs.filter(isEnding).length, off: jobs.filter((j) => !j.is_active).length, all: jobs.length,
  };
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((j) => {
      if (q && !`${j.title} ${j.companies?.name ?? ""}`.toLowerCase().includes(q)) return false;
      if (field !== "any" && j.category !== field) return false;
      if (city !== "any" && (j.is_remote ? "Remote" : (j.location || "").split(",")[0].trim()) !== city) return false;
      if (company !== "any" && j.company_id !== company) return false;
      if (view === "live") return !!j.is_active;
      if (view === "featured") return !!j.is_active && !!j.is_featured;
      if (view === "ending") return isEnding(j);
      if (view === "off") return !j.is_active;
      return true;
    });
  }, [jobs, search, field, city, company, view, data]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE);
  const allOnPage = shown.length > 0 && shown.every((j) => selected.has(j.id));
  const chosen = jobs.filter((j) => selected.has(j.id));

  async function update(ids: string[], patch: { is_active?: boolean; is_featured?: boolean }, msg: string) {
    const { error } = await supabase.from("jobs").update(patch).in("id", ids);
    if (error) { toast.error("Could not update the job"); return; }
    toast.success(msg);
    refresh();
  }
  async function remove(list: Job[]) {
    const { error } = await supabase.from("jobs").delete().in("id", list.map((j) => j.id));
    if (error) { toast.error("Could not delete. Jobs with applications or payments may need to be paused instead."); return; }
    toast.success(list.length === 1 ? "Job deleted" : `${list.length} jobs deleted`);
    setSelected(new Set());
    setConfirmDelete(null);
    refresh();
  }
  const status = (j: Job) => {
    if (!j.is_active) return j.payment_status === "awaiting_payment" ? <Tag tone="amber">Awaiting payment</Tag> : <Tag>Paused or ended</Tag>;
    const e = endOf(j);
    if (e !== null && isEnding(j)) return <Tag tone="amber">Ends in {Math.max(1, Math.ceil((e - Date.now()) / 864e5))} days</Tag>;
    return <Tag tone="green">Live</Tag>;
  };
  const exportCsv = () => downloadCsv(`jobsal-jobs-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["Title", "Company", "Field", "City", "Applications", "Posted", "Live", "Featured"],
    ...filtered.map((j) => [j.title, j.companies?.name, j.category, j.is_remote ? "Remote" : j.location, data?.apps[j.id] ?? 0, j.created_at.slice(0, 10), j.is_active ? "yes" : "no", j.is_featured ? "yes" : "no"]),
  ]);

  return (
    <AdminPage>
      <PageHeader title="Jobs" sub="Every job posted on jobs.al." actions={<button type="button" className={btn} onClick={exportCsv}><Download className="h-4 w-4" />Export</button>} />
      <StatGrid>
        <StatCard label="Live jobs" value={counts.live} hint={`+${jobs.filter((j) => Date.parse(j.created_at) >= Date.now() - 30 * 864e5).length} posted in the last 30 days`} active={view === "live"} onClick={() => setView("live")} />
        <StatCard label="Featured" value={counts.featured} hint="shown first and on the homepage" active={view === "featured"} onClick={() => setView("featured")} />
        <StatCard label="Ending in 7 days" value={counts.ending} hint="deadline or package end" active={view === "ending"} onClick={() => setView("ending")} />
        <StatCard label="Applications, 30 days" value={data?.apps30 ?? "·"} hint={`${data?.apps7 ?? 0} in the last 7 days`} to="/admin/applications" />
      </StatGrid>

      <Card>
        <Tabs<View> value={view} onChange={setView} tabs={[
          { key: "live", label: "Live", count: counts.live }, { key: "featured", label: "Featured", count: counts.featured },
          { key: "ending", label: "Ending soon", count: counts.ending }, { key: "off", label: "Paused or ended", count: counts.off }, { key: "all", label: "All", count: counts.all },
        ]} />
        <FilterBar>
          <label className={cn(inputCls, "flex flex-[1_1_220px] items-center gap-2")}>
            <Search className="h-4 w-4 text-muted-foreground" />
            <input value={search} onChange={(e) => { setSearch(e.target.value); if (params.get("q")) setParams({}, { replace: true }); }} placeholder="Search job title or company" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
            {search && <button type="button" aria-label="Clear" onClick={() => { setSearch(""); setParams({}, { replace: true }); }}><X className="h-4 w-4 text-muted-foreground" /></button>}
          </label>
          <Select value={field} onValueChange={setField}><SelectTrigger className="h-[38px] w-[150px] rounded-[10px]"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="any">Field: any</SelectItem>{fields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent></Select>
          <Select value={city} onValueChange={setCity}><SelectTrigger className="h-[38px] w-[140px] rounded-[10px]"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="any">City: any</SelectItem>{cities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
          <Select value={company} onValueChange={setCompany}><SelectTrigger className="h-[38px] w-[170px] rounded-[10px]"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="any">Company: any</SelectItem>{companies.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectContent></Select>
        </FilterBar>
        <BulkBar count={selected.size} onClear={() => setSelected(new Set())}>
          <button type="button" className={bulkBtn} onClick={() => update([...selected], { is_featured: true }, "Marked as featured")}><Star className="h-3.5 w-3.5" />Feature</button>
          <button type="button" className={bulkBtn} onClick={() => update([...selected], { is_active: false }, "Jobs paused")}><Pause className="h-3.5 w-3.5" />Pause</button>
          <button type="button" className={bulkBtn} onClick={() => update([...selected], { is_active: true }, "Jobs are live again")}><Play className="h-3.5 w-3.5" />Make live</button>
          <button type="button" className={bulkBtn} onClick={() => setConfirmDelete(chosen)}><Trash2 className="h-3.5 w-3.5" />Delete</button>
        </BulkBar>
        {isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading jobs…</p> : filtered.length === 0 ? <Empty title="No jobs here">Try another tab or filter.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className={theadCls}><tr>
                <th className={cn(th, "w-10")}><input type="checkbox" aria-label="Select page" checked={allOnPage} onChange={() => setSelected((s) => { const n = new Set(s); shown.forEach((j) => (allOnPage ? n.delete(j.id) : n.add(j.id))); return n; })} /></th>
                <th className={th}>Job</th><th className={cn(th, "hidden lg:table-cell")}>Field</th><th className={cn(th, "hidden md:table-cell")}>City</th>
                <th className={cn(th, "hidden sm:table-cell")}>Applied</th><th className={cn(th, "hidden lg:table-cell")}>Posted</th><th className={th}>Status</th><th className={th}>Featured</th><th className={th} />
              </tr></thead>
              <tbody>
                {shown.map((j) => (
                  <tr key={j.id} className={trCls}>
                    <td className={td}><input type="checkbox" aria-label={`Select ${j.title}`} checked={selected.has(j.id)} onChange={() => setSelected((s) => { const n = new Set(s); n.has(j.id) ? n.delete(j.id) : n.add(j.id); return n; })} /></td>
                    <td className={td}><strong className="block max-w-[320px] truncate text-ink">{j.title}</strong><span className="block max-w-[320px] truncate text-[13px] text-muted-foreground">{j.companies?.name || "No company"}</span></td>
                    <td className={cn(td, "hidden lg:table-cell")}>{j.category || "·"}</td>
                    <td className={cn(td, "hidden md:table-cell")}>{j.is_remote ? "Remote" : j.location || "·"}</td>
                    <td className={cn(td, "hidden sm:table-cell")}><Link to={`/admin/applications?job=${j.id}`} className="font-semibold text-ink hover:text-brand-red">{data?.apps[j.id] ?? 0}</Link></td>
                    <td className={cn(td, "hidden whitespace-nowrap text-muted-foreground lg:table-cell")} title={fmtDay(j.created_at)}>{ago(j.created_at)}</td>
                    <td className={td}>{status(j)}</td>
                    <td className={td}>
                      <button type="button" aria-label={j.is_featured ? "Remove featured" : "Feature this job"} aria-pressed={!!j.is_featured} onClick={() => update([j.id], { is_featured: !j.is_featured }, j.is_featured ? "No longer featured" : "Marked as featured")}>
                        <Star className={cn("h-[18px] w-[18px]", j.is_featured ? "fill-[#F5B400] text-[#E0A100]" : "text-[#CFCBC4] hover:text-[#E0A100]")} />
                      </button>
                    </td>
                    <td className={cn(td, "text-right")}>
                      <DropdownMenu>
                        <DropdownMenuTrigger aria-label="More" className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F1EFEB]"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          {j.slug && <DropdownMenuItem asChild><a href={`/jobs/${j.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />View on site</a></DropdownMenuItem>}
                          <DropdownMenuItem asChild><Link to={`/admin/applications?job=${j.id}`}><ClipboardList className="mr-2 h-4 w-4" />Applications</Link></DropdownMenuItem>
                          <DropdownMenuItem onClick={() => update([j.id], { is_active: !j.is_active }, j.is_active ? "Job paused" : "Job is live again")}>
                            {j.is_active ? <><Pause className="mr-2 h-4 w-4" />Pause</> : <><Play className="mr-2 h-4 w-4" />Make live</>}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => setConfirmDelete([j])} className="text-brand-red"><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={pages} total={filtered.length} from={(page - 1) * PAGE + 1} to={Math.min(page * PAGE, filtered.length)} onPage={setPage} />
      </Card>

      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmDelete?.length === 1 ? `Delete "${confirmDelete[0].title}"?` : `Delete ${confirmDelete?.length} jobs?`}</AlertDialogTitle>
            <AlertDialogDescription>This can't be undone. To take a job off the site but keep it, pause it instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); confirmDelete && remove(confirmDelete); }} className="bg-brand-red hover:bg-brand-dark">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminPage>
  );
}
