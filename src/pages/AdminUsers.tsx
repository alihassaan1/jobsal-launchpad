import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Mail, LogIn, KeyRound, FileText, Trash2, X, MoreHorizontal, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ensureCompanyForUser } from "@/lib/ensureCompany";
import { setImpersonationState } from "@/components/ImpersonationBanner";
import { openResume, downloadCsv, fnError } from "@/lib/adminFiles";
import {
  AdminPage, PageHeader, StatGrid, StatCard, Card, Tabs, FilterBar, Tag, Who, Avatar, Empty, Pager, BulkBar,
  th, td, tableCls, theadCls, trCls, inputCls, btn, btnSm, bulkBtn, fmtDay, ago,
} from "@/components/admin/ui";
import { cn } from "@/lib/utils";

type Role = "admin" | "employer" | "job_seeker" | "none";
type U = {
  id: string; email: string; full_name: string | null; created_at: string; location: string | null; avatar_url: string | null;
  role: Role; applications: number; resumes: { id: string; title: string; resume_file_url: string | null }[]; sub: { tier: string; status: string } | null;
};
type View = "all" | "job_seeker" | "employer" | "admin" | "nocv";
const ROLE_LABEL: Record<Role, string> = { admin: "Admin", employer: "Employer", job_seeker: "Job seeker", none: "No role" };
const ROLE_TONE = { admin: "red", employer: "blue", job_seeker: "gray", none: "gray" } as const;
const PAGE = 25;

async function fetchAll<T>(build: (from: number, to: number) => any): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await build(page * 1000, page * 1000 + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < 1000) break;
  }
  return rows;
}

async function loadUsers(): Promise<U[]> {
  const profiles = await fetchAll<any>((f, t) => supabase.from("profiles").select("id, email, full_name, created_at, location, avatar_url").order("created_at", { ascending: false }).range(f, t));
  const [roles, subs, apps, resumes] = await Promise.all([
    fetchAll<any>((f, t) => supabase.from("user_roles").select("user_id, role").range(f, t)),
    fetchAll<any>((f, t) => supabase.from("subscriptions").select("user_id, tier, status").range(f, t)),
    fetchAll<any>((f, t) => supabase.from("applications").select("applicant_id").range(f, t)),
    fetchAll<any>((f, t) => supabase.from("resumes").select("id, user_id, title, resume_file_url").eq("is_active", true).order("created_at", { ascending: false }).range(f, t)),
  ]);
  const roleMap = new Map<string, Role>();
  const rank = (r: string) => (r === "admin" ? 3 : r === "employer" ? 2 : r === "job_seeker" ? 1 : 0);
  roles.forEach((r) => { const cur = roleMap.get(r.user_id); if (!cur || rank(r.role) > rank(cur)) roleMap.set(r.user_id, r.role); });
  const subMap = new Map<string, any>(); subs.forEach((s) => subMap.set(s.user_id, s));
  const appMap = new Map<string, number>(); apps.forEach((a) => appMap.set(a.applicant_id, (appMap.get(a.applicant_id) || 0) + 1));
  const resMap = new Map<string, any[]>(); resumes.forEach((r) => resMap.set(r.user_id, [...(resMap.get(r.user_id) || []), r]));
  return profiles.map((p) => ({ ...p, role: roleMap.get(p.id) || "none", applications: appMap.get(p.id) || 0, resumes: resMap.get(p.id) || [], sub: subMap.get(p.id) || null }));
}

export default function AdminUsers() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const [view, setView] = useState<View>("all");
  const [joined, setJoined] = useState("any");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { const q = params.get("q"); if (q !== null) { setSearch(q); setView("all"); } }, [params]);
  useEffect(() => setPage(1), [search, view, joined]);

  const { data: users = [], isLoading } = useQuery({ queryKey: ["admin-users"], queryFn: loadUsers });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-users"] });

  const since = (days: number) => Date.now() - days * 864e5;
  const stats = useMemo(() => {
    const seekers = users.filter((u) => u.role === "job_seeker");
    const employers = users.filter((u) => u.role === "employer");
    const week = users.filter((u) => Date.parse(u.created_at) >= since(7));
    return {
      seekers: seekers.length, seekers30: seekers.filter((u) => Date.parse(u.created_at) >= since(30)).length,
      employers: employers.length, employers30: employers.filter((u) => Date.parse(u.created_at) >= since(30)).length,
      withCv: seekers.filter((u) => u.resumes.length).length,
      week: week.length, weekSeekers: week.filter((u) => u.role === "job_seeker").length, weekEmployers: week.filter((u) => u.role === "employer").length,
      admins: users.filter((u) => u.role === "admin").length,
      noCv: seekers.filter((u) => !u.resumes.length).length,
    };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (q && !`${u.full_name ?? ""} ${u.email}`.toLowerCase().includes(q)) return false;
      if (view === "nocv" && !(u.role === "job_seeker" && !u.resumes.length)) return false;
      if (view !== "all" && view !== "nocv" && u.role !== view) return false;
      if (joined !== "any" && Date.parse(u.created_at) < since(Number(joined))) return false;
      return true;
    });
  }, [users, search, view, joined]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE);
  const open = users.find((u) => u.id === openId) || null;

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOnPage = shown.length > 0 && shown.every((u) => selected.has(u.id));
  const exportRows = (list: U[]) => downloadCsv(`jobsal-users-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["Name", "Email", "Role", "Joined", "Applications", "CVs", "Package"],
    ...list.map((u) => [u.full_name, u.email, ROLE_LABEL[u.role], u.created_at.slice(0, 10), u.applications, u.resumes.length, u.sub?.tier ?? ""]),
  ]);
  const emailSelected = () => {
    const emails = users.filter((u) => selected.has(u.id)).map((u) => u.email);
    window.location.href = `mailto:info@jobs.al?bcc=${encodeURIComponent(emails.join(","))}`;
  };

  async function changeRole(u: U, role: Role) {
    if (role === u.role || role === "none") return;
    setBusy("role");
    await supabase.from("user_roles").delete().eq("user_id", u.id);
    const { error } = await supabase.from("user_roles").insert([{ user_id: u.id, role: role as any }]);
    if (error) { setBusy(null); toast.error("Could not change the role"); return; }
    if (role === "employer") {
      const companyId = await ensureCompanyForUser({ userId: u.id, fullName: u.full_name, email: u.email });
      if (!companyId) toast.warning("Role changed, but no company was created. Add one from Companies.");
      supabase.functions.invoke("send-email", { body: { to: u.email, templateSlug: "role-upgrade-employer", data: { name: u.full_name || "" }, userId: u.id } }).catch(() => {});
    }
    setBusy(null);
    toast.success(`${u.full_name || u.email} is now ${ROLE_LABEL[role].toLowerCase()}`);
    refresh();
  }

  async function resetPassword(u: U) {
    if (!confirm(`Reset the password for ${u.email} to "Login123"?`)) return;
    setBusy("reset");
    const { data: s } = await supabase.auth.getSession();
    const token = s.session?.access_token;
    if (!token) { setBusy(null); toast.error("Your admin session expired. Sign in again."); return; }
    const { data, error } = await supabase.functions.invoke("admin-reset-password", { body: { email: u.email, password: "Login123" }, headers: { Authorization: `Bearer ${token}` } });
    setBusy(null);
    if (error || data?.error) { toast.error(await fnError(data, error, "Could not reset the password")); return; }
    toast.success(`Password for ${u.email} is now Login123`);
  }

  async function impersonate(u: U) {
    if (u.role === "admin") { toast.error("You can't sign in as another admin."); return; }
    if (!confirm(`Sign in as ${u.email}? You'll see the site exactly as they do. Use the banner at the top to return. This is logged.`)) return;
    setBusy("login");
    try {
      const { data: s } = await supabase.auth.getSession();
      const access = s.session?.access_token, refreshToken = s.session?.refresh_token;
      if (!access || !refreshToken) { toast.error("Your admin session expired. Sign in again."); return; }
      const { data, error } = await supabase.functions.invoke("admin-impersonate", { body: { target_user_id: u.id }, headers: { Authorization: `Bearer ${access}` } });
      if (error || data?.error || !data?.hashed_token) { toast.error(data?.error || error?.message || "Could not sign in as this user"); return; }
      setImpersonationState({ admin_access_token: access, admin_refresh_token: refreshToken, target_email: u.email, target_name: u.full_name || u.email });
      const { error: otp } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: data.hashed_token });
      if (otp) { setImpersonationState(null); toast.error(`Could not sign in: ${otp.message}`); return; }
      window.location.href = "/";
    } finally { setBusy(null); }
  }

  async function deleteUser(u: U) {
    if (!confirm(`Permanently delete ${u.email}? Their CV and applications are removed. Invoices and payments are kept. This can't be undone.`)) return;
    setBusy("delete");
    const { data, error } = await supabase.functions.invoke("admin-delete-user", { body: { user_id: u.id } });
    setBusy(null);
    if (error || data?.error) { toast.error(await fnError(data, error, "Could not delete the user")); return; }
    toast.success(`${u.email} deleted`);
    setOpenId(null);
    refresh();
  }

  const tabs: { key: View; label: string; count: number }[] = [
    { key: "all", label: "Everyone", count: users.length }, { key: "job_seeker", label: "Job seekers", count: stats.seekers },
    { key: "employer", label: "Employers", count: stats.employers }, { key: "admin", label: "Admins", count: stats.admins },
    { key: "nocv", label: "No CV yet", count: stats.noCv },
  ];

  return (
    <AdminPage>
      <PageHeader title="Users" sub="Everyone with an account on jobs.al." actions={<button type="button" className={btn} onClick={() => exportRows(filtered)}><Download className="h-4 w-4" />Export CSV</button>} />
      <StatGrid>
        <StatCard label="Job seekers" value={stats.seekers} hint={`+${stats.seekers30} in the last 30 days`} active={view === "job_seeker"} onClick={() => setView("job_seeker")} />
        <StatCard label="Employers" value={stats.employers} hint={`+${stats.employers30} in the last 30 days`} active={view === "employer"} onClick={() => setView("employer")} />
        <StatCard label="With a CV" value={stats.withCv} hint={`of ${stats.seekers} job seekers`} active={view === "nocv"} onClick={() => setView("nocv")} />
        <StatCard label="Signed up this week" value={stats.week} hint={`${stats.weekSeekers} seekers, ${stats.weekEmployers} employers`} active={joined === "7"} onClick={() => { setView("all"); setJoined(joined === "7" ? "any" : "7"); }} />
      </StatGrid>

      <Card>
        <Tabs tabs={tabs} value={view} onChange={setView} />
        <FilterBar>
          <label className={cn(inputCls, "flex flex-[1_1_240px] items-center gap-2")}>
            <Search className="h-4 w-4 text-muted-foreground" />
            <input value={search} onChange={(e) => { setSearch(e.target.value); if (params.get("q")) setParams({}, { replace: true }); }} placeholder="Search name or email" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
            {search && <button type="button" aria-label="Clear" onClick={() => { setSearch(""); setParams({}, { replace: true }); }}><X className="h-4 w-4 text-muted-foreground" /></button>}
          </label>
          <Select value={joined} onValueChange={setJoined}>
            <SelectTrigger className="h-[38px] w-[170px] rounded-[10px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Joined: any time</SelectItem><SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem><SelectItem value="90">Last 90 days</SelectItem>
            </SelectContent>
          </Select>
        </FilterBar>
        <BulkBar count={selected.size} onClear={() => setSelected(new Set())}>
          <button type="button" className={bulkBtn} onClick={emailSelected}><Mail className="h-3.5 w-3.5" />Email</button>
          <button type="button" className={bulkBtn} onClick={() => exportRows(users.filter((u) => selected.has(u.id)))}><Download className="h-3.5 w-3.5" />Export</button>
        </BulkBar>
        {isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading users…</p> : filtered.length === 0 ? <Empty title="No users found">Try another search or tab.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className={theadCls}><tr>
                <th className={cn(th, "w-10")}><input type="checkbox" aria-label="Select page" checked={allOnPage} onChange={() => setSelected((s) => { const n = new Set(s); shown.forEach((u) => (allOnPage ? n.delete(u.id) : n.add(u.id))); return n; })} /></th>
                <th className={th}>Person</th><th className={th}>Role</th><th className={cn(th, "hidden sm:table-cell")}>Joined</th>
                <th className={cn(th, "hidden sm:table-cell")}>Applied</th><th className={cn(th, "hidden sm:table-cell")}>CV</th><th className={cn(th, "hidden lg:table-cell")}>Package</th><th className={th} />
              </tr></thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id} className={cn(trCls, "cursor-pointer")} onClick={() => setOpenId(u.id)}>
                    <td className={td} onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${u.email}`} checked={selected.has(u.id)} onChange={() => toggle(u.id)} /></td>
                    <td className={td}><Who name={u.full_name || u.email.split("@")[0]} sub={u.email} src={u.avatar_url} /></td>
                    <td className={td}><Tag tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Tag></td>
                    <td className={cn(td, "hidden whitespace-nowrap text-muted-foreground sm:table-cell")} title={fmtDay(u.created_at)}>{ago(u.created_at)}</td>
                    <td className={cn(td, "hidden sm:table-cell")}>{u.role === "employer" ? <span className="text-muted-foreground">·</span> : u.applications}</td>
                    <td className={cn(td, "hidden sm:table-cell")}>{u.resumes.length ? <Tag tone="green">Has CV</Tag> : u.role === "employer" ? <span className="text-muted-foreground">·</span> : <span className="text-[13px] text-muted-foreground">No CV</span>}</td>
                    <td className={cn(td, "hidden lg:table-cell")}>{u.sub ? <Tag tone={u.sub.status === "active" ? "purple" : "gray"}>{u.sub.tier}</Tag> : <span className="text-muted-foreground">·</span>}</td>
                    <td className={cn(td, "text-right")} onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger aria-label="More" className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F1EFEB]"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem onClick={() => setOpenId(u.id)}>Open details</DropdownMenuItem>
                          <DropdownMenuItem asChild><a href={`mailto:${u.email}`}><Mail className="mr-2 h-4 w-4" />Send email</a></DropdownMenuItem>
                          {u.role !== "admin" && <DropdownMenuItem onClick={() => impersonate(u)}><LogIn className="mr-2 h-4 w-4" />Log in as user</DropdownMenuItem>}
                          <DropdownMenuItem onClick={() => resetPassword(u)}><KeyRound className="mr-2 h-4 w-4" />Reset password</DropdownMenuItem>
                          {u.role !== "admin" && (<><DropdownMenuSeparator /><DropdownMenuItem onClick={() => deleteUser(u)} className="text-brand-red"><Trash2 className="mr-2 h-4 w-4" />Delete user</DropdownMenuItem></>)}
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

      <Sheet open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-[440px]">
          {open && <UserPanel u={open} busy={busy} onRole={(r) => changeRole(open, r)} onReset={() => resetPassword(open)} onLogin={() => impersonate(open)} onDelete={() => deleteUser(open)} />}
        </SheetContent>
      </Sheet>
    </AdminPage>
  );
}

function UserPanel({ u, busy, onRole, onReset, onLogin, onDelete }: { u: U; busy: string | null; onRole: (r: Role) => void; onReset: () => void; onLogin: () => void; onDelete: () => void }) {
  const { data: apps = [] } = useQuery({
    queryKey: ["admin-user-apps", u.id], enabled: u.applications > 0,
    queryFn: async () => {
      const { data } = await supabase.from("applications").select("id, status, viewed_at, created_at, job_id").eq("applicant_id", u.id).order("created_at", { ascending: false }).limit(8);
      const ids = [...new Set((data || []).map((a) => a.job_id))];
      const { data: jobs } = ids.length ? await supabase.from("jobs").select("id, title, companies(name)").in("id", ids) : { data: [] as any[] };
      return (data || []).map((a) => { const j: any = (jobs || []).find((x: any) => x.id === a.job_id); return { ...a, title: j?.title ?? "Job removed", company: j?.companies?.name ?? "" }; });
    },
  });
  const seen = (a: any) => a.viewed_at || a.status !== "applied";
  return (
    <div className="flex flex-col">
      <div className="flex items-start gap-3.5 border-b border-border px-6 py-5">
        <Avatar name={u.full_name || u.email} src={u.avatar_url} size={44} />
        <div className="min-w-0 flex-1">
          <SheetTitle className="font-display text-xl font-bold">{u.full_name || u.email.split("@")[0]}</SheetTitle>
          <p className="truncate text-[13px] text-muted-foreground">{u.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5"><Tag tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Tag>{u.resumes.length > 0 && <Tag tone="green">Has CV</Tag>}{u.sub && <Tag tone="purple">{u.sub.tier}</Tag>}</div>
        </div>
      </div>
      <div className="flex flex-col gap-5 px-6 py-5">
        <div className="grid grid-cols-2 gap-2">
          <a href={`mailto:${u.email}`} className={btnSm}><Mail className="h-3.5 w-3.5" />Send email</a>
          <button type="button" className={btnSm} disabled={u.role === "admin" || busy === "login"} onClick={onLogin}><LogIn className="h-3.5 w-3.5" />Log in as user</button>
          <button type="button" className={btnSm} disabled={busy === "reset"} onClick={onReset}><KeyRound className="h-3.5 w-3.5" />Reset password</button>
          <button type="button" className={btnSm} disabled={!u.resumes[0]?.resume_file_url} title={u.resumes.length && !u.resumes[0].resume_file_url ? "Made in the CV builder, no file" : undefined} onClick={() => u.resumes[0]?.resume_file_url && openResume(u.resumes[0].resume_file_url)}><FileText className="h-3.5 w-3.5" />Open CV</button>
        </div>
        <div className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">Account</div>
        <dl className="grid grid-cols-[110px_1fr] items-center gap-x-3 gap-y-2.5 text-sm">
          <dt className="text-muted-foreground">Joined</dt><dd>{fmtDay(u.created_at)}</dd>
          <dt className="text-muted-foreground">Role</dt>
          <dd>
            <Select value={u.role === "none" ? undefined : u.role} onValueChange={(v) => onRole(v as Role)} disabled={busy === "role"}>
              <SelectTrigger className="h-9 w-[170px] rounded-[10px]"><SelectValue placeholder="No role" /></SelectTrigger>
              <SelectContent><SelectItem value="job_seeker">Job seeker</SelectItem><SelectItem value="employer">Employer</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
            </Select>
          </dd>
          {u.location && (<><dt className="text-muted-foreground">City</dt><dd>{u.location}</dd></>)}
          <dt className="text-muted-foreground">CVs</dt><dd>{u.resumes.length ? u.resumes.map((r) => r.title).join(", ") : "None"}</dd>
        </dl>
        {u.role !== "employer" && (<>
          <div className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">Applications · {u.applications}</div>
          {u.applications === 0 ? <p className="text-sm text-muted-foreground">Hasn't applied yet.</p> : (
            <div className="flex flex-col gap-2.5">
              {apps.map((a: any) => (
                <div key={a.id} className="flex items-start justify-between gap-3 text-sm">
                  <span className="min-w-0"><strong className="block truncate">{a.title}</strong><span className="text-[13px] text-muted-foreground">{[a.company, ago(a.created_at)].filter(Boolean).join(" · ")}</span></span>
                  <Tag tone={seen(a) ? "green" : "amber"}>{seen(a) ? "Seen" : "Not seen"}</Tag>
                </div>
              ))}
              {u.applications > apps.length && apps.length > 0 && <p className="text-[13px] text-muted-foreground">and {u.applications - apps.length} more</p>}
            </div>
          )}
        </>)}
        {u.role !== "admin" && (
          <div className="mt-1 flex items-center justify-between gap-3 rounded-xl border border-[#F3C9CC] bg-[#FFF8F8] p-3.5">
            <span className="text-[13px]"><strong className="block text-[#A8141F]">Delete user</strong><span className="text-muted-foreground">Removes the account, CV and applications.</span></span>
            <button type="button" disabled={busy === "delete"} onClick={onDelete} className={cn(btnSm, "border-[#F3C9CC] text-[#A8141F]")}><Trash2 className="h-3.5 w-3.5" />Delete</button>
          </div>
        )}
      </div>
    </div>
  );
}
