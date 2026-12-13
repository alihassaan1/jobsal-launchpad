import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@/lib/router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Search, Check, Plus, Loader2, Download, X, MoreHorizontal, ExternalLink, ClipboardList, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { CompanyDetailSheet } from "@/components/admin/CompanyDetailSheet";
import { downloadCsv } from "@/lib/adminFiles";
import {
  AdminPage, PageHeader, StatGrid, StatCard, Card, Tabs, FilterBar, Tag, Who, Empty, Pager,
  th, td, tableCls, theadCls, trCls, inputCls, btn, btnPrimary, btnSm, ago,
} from "@/components/admin/ui";
import { cn } from "@/lib/utils";

type View = "all" | "unverified" | "verified" | "package" | "missing" | "draft";
const PAGE = 25;

export default function AdminCompanies() {
  const { user } = useAuth();
  const [companies, setCompanies] = useState<any[]>([]);
  const [unpaid, setUnpaid] = useState(0);
  const [loading, setLoading] = useState(true);
  const [companyAppCounts, setCompanyAppCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    (supabase.rpc as any)("admin_application_counts").then(({ data }: any) => {
      const m: Record<string, number> = {};
      (data || []).forEach((r: any) => { if (r.company_id) m[r.company_id] = (m[r.company_id] || 0) + Number(r.total); });
      setCompanyAppCounts(m);
    });
  }, []);
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<View>("all");
  const [searchTerm, setSearchTerm] = useState(() => params.get("q") || "");
  const [city, setCity] = useState("any");
  const [sort, setSort] = useState("new");
  const [page, setPage] = useState(1);
  useEffect(() => { const q = params.get("q"); if (q !== null) { setSearchTerm(q); setFilter("all"); } }, [params]);
  useEffect(() => setPage(1), [filter, searchTerm, city, sort]);
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [creating, setCreating] = useState(false);
  const [newCompany, setNewCompany] = useState({
    name: "",
    description: "",
    industry: "",
    location: "",
    website: "",
    email: "",
    phone: "",
    logo_url: "",
    owner_email: "",
  });

  useEffect(() => {
    fetchCompanies();
  }, []);

  const generateSlug = (name: string) =>
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') + '-' + Date.now().toString(36);

  const handleCreateCompany = async () => {
    if (!newCompany.name.trim()) {
      toast.error("Company name is required");
      return;
    }
    if (!user) {
      toast.error("You must be signed in");
      return;
    }

    setCreating(true);
    try {
      // Resolve owner: if admin entered an email, look up that user; otherwise self.
      let ownerId = user.id;
      const ownerEmail = newCompany.owner_email.trim().toLowerCase();
      if (ownerEmail) {
        const { data: ownerProfile, error: ownerErr } = await supabase
          .from('profiles')
          .select('id')
          .ilike('email', ownerEmail)
          .maybeSingle();
        if (ownerErr) {
          console.warn('Owner lookup error:', ownerErr);
        }
        if (!ownerProfile) {
          toast.error(`No user found with email ${ownerEmail}. Leave blank to assign to yourself.`);
          setCreating(false);
          return;
        }
        ownerId = ownerProfile.id;
      }

      const { error } = await supabase.from('companies').insert({
        name: newCompany.name.trim(),
        slug: generateSlug(newCompany.name),
        description: newCompany.description || null,
        industry: newCompany.industry || null,
        location: newCompany.location || null,
        website: newCompany.website || null,
        email: newCompany.email || null,
        phone: newCompany.phone || null,
        logo_url: newCompany.logo_url || null,
        owner_id: ownerId,
      });

      if (error) throw error;

      toast.success("Company created");
      setCreateOpen(false);
      setNewCompany({
        name: "", description: "", industry: "", location: "",
        website: "", email: "", phone: "", logo_url: "", owner_email: "",
      });
      fetchCompanies();
    } catch (err: any) {
      console.error('Create company error:', err);
      toast.error(err.message || "Failed to create company");
    } finally {
      setCreating(false);
    }
  };

  const fetchCompanies = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching companies:', error);
        toast.error("Failed to load companies");
        setCompanies([]);
        return;
      }

      const list = data ?? [];

      // Fetch all employer user_roles so we can surface employers without a company yet
      const { data: employerRoles, error: rolesErr } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'employer');
      if (rolesErr) console.warn('Could not load employer roles:', rolesErr);

      const employerIds = Array.from(new Set((employerRoles || []).map((r: any) => r.user_id)));
      // Team members linked to companies (owner/recruiter/viewer)
      const { data: membersData, error: membersErr } = await supabase
        .from('company_members')
        .select('company_id, user_id, role');
      if (membersErr) console.warn('Could not load company members:', membersErr);
      const membersByCompany: Record<string, { user_id: string; role: string }[]> = {};
      for (const m of (membersData || []) as any[]) {
        (membersByCompany[m.company_id] ||= []).push({ user_id: m.user_id, role: m.role });
      }

      const linkedUserIds = new Set<string>([
        ...list.map((c: any) => c.owner_id),
        ...((membersData || []) as any[]).map((m) => m.user_id),
      ]);
      const orphanEmployerIds = employerIds.filter((id) => !linkedUserIds.has(id));

      // Profiles needed: owners, team members, orphan employers
      const profileIds = Array.from(
        new Set([
          ...list.map((c: any) => c.owner_id).filter(Boolean),
          ...((membersData || []) as any[]).map((m) => m.user_id),
          ...orphanEmployerIds,
        ])
      );

      let profilesById: Record<string, { full_name: string | null; email: string | null; created_at?: string }> = {};
      if (profileIds.length > 0) {
        const { data: profilesData, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name, email, created_at')
          .in('id', profileIds);

        if (profilesError) {
          console.warn('Could not load owner profiles:', profilesError);
        } else if (profilesData) {
          profilesById = Object.fromEntries(
            profilesData.map((p: any) => [p.id, { full_name: p.full_name, email: p.email, created_at: p.created_at }])
          );
        }
      }

      // Count live jobs per company in a single query
      let jobsCountById: Record<string, number> = {};
      if (list.length > 0) {
        const { data: jobsData, error: jobsError } = await supabase
          .from('jobs')
          .select('company_id')
          .eq('is_active', true)
          .in('company_id', list.map((c: any) => c.id));

        if (!jobsError && jobsData) {
          for (const j of jobsData as any[]) {
            if (!j.company_id) continue;
            jobsCountById[j.company_id] = (jobsCountById[j.company_id] || 0) + 1;
          }
        }
      }

      const packageById: Record<string, string> = {};
      let unpaidOffers = 0;
      if (list.length > 0) {
        const { data: offerRows } = await supabase
          .from('client_package_offers')
          .select('company_id, package_name, status, expires_at')
          .in('company_id', list.map((c: any) => c.id))
          .in('status', ['offered', 'paid']);
        for (const o of (offerRows || []) as any[]) {
          if (o.status === 'offered') unpaidOffers++;
          if (o.status === 'paid' && new Date(o.expires_at) <= new Date()) continue;
          const label = `${o.package_name || 'Private package'}${o.status === 'paid' ? '' : ' (awaiting payment)'}`;
          if (!packageById[o.company_id] || o.status === 'paid') packageById[o.company_id] = label;
        }
        const ownerIds = list.map((c: any) => c.owner_id).filter(Boolean);
        const { data: subRows } = await supabase
          .from('subscriptions')
          .select('user_id, plan_slug, status, current_period_end')
          .in('user_id', ownerIds)
          .eq('status', 'active');
        for (const c of list as any[]) {
          if (packageById[c.id]) continue;
          const sub = (subRows || []).find((x: any) => x.user_id === c.owner_id && x.plan_slug && (!x.current_period_end || new Date(x.current_period_end) > new Date()));
          if (sub) packageById[c.id] = `${String(sub.plan_slug).replace(/^package:/, '').replace(/^\w/, (m: string) => m.toUpperCase())} (monthly)`;
        }
      }

      const companiesEnriched = list.map((c: any) => ({
        package_label: packageById[c.id] || null,
        ...c,
        profiles: profilesById[c.owner_id] || null,
        team: (membersByCompany[c.id] || [])
          .filter((m) => m.user_id !== c.owner_id)
          .map((m) => ({ ...m, ...(profilesById[m.user_id] || {}) })),
        jobs_count: jobsCountById[c.id] || 0,
        is_orphan_employer: false,
      }));

      // Synthetic rows for employers without a company
      const orphanRows = orphanEmployerIds.map((uid) => {
        const p = profilesById[uid];
        return {
          id: `orphan-${uid}`,
          owner_id: uid,
          name: p?.full_name || p?.email?.split('@')[0] || 'Unknown employer',
          location: null,
          is_verified: false,
          sponsorship_plan: 'none',
          is_sponsored: false,
          views_count: 0,
          followers_count: 0,
          jobs_count: 0,
          created_at: p?.created_at || new Date().toISOString(),
          profiles: p ? { full_name: p.full_name, email: p.email } : null,
          is_orphan_employer: true,
        };
      });

      const merged = [...companiesEnriched, ...orphanRows].sort((a, b) => {
        const ta = new Date(a.created_at || 0).getTime();
        const tb = new Date(b.created_at || 0).getTime();
        return tb - ta;
      });
      setCompanies(merged);
      setUnpaid(unpaidOffers);
    } catch (error) {
      console.error('Error:', error);
      toast.error("Failed to load companies");
    } finally {
      setLoading(false);
    }
  };

  const toggleVerification = async (companyId: string, currentStatus: boolean) => {
    const { error } = await supabase.from('companies').update({ is_verified: !currentStatus }).eq('id', companyId);
    if (error) { toast.error("Could not change the verified badge"); return; }
    toast.success(currentStatus ? "Verified badge removed" : "Company verified");
    fetchCompanies();
  };

  const real = companies.filter((c) => !c.is_orphan_employer);
  const isDraft = (c: any) => /\(draft\)\s*$/i.test(c.name || "");
  const cities = useMemo(() => [...new Set(real.map((c) => (c.location || "").split(",")[0].trim()).filter(Boolean))].sort(), [companies]);
  const since30 = Date.now() - 30 * 864e5;
  const unverified = real.filter((c) => !c.is_verified && !isDraft(c));
  const oldestUnverified = unverified.reduce((m: number | null, c) => { const t = Date.parse(c.created_at); return m === null || t < m ? t : m; }, null);
  const counts: Record<View, number> = {
    all: real.length, unverified: unverified.length, verified: real.filter((c) => c.is_verified).length,
    package: real.filter((c) => c.package_label).length, missing: companies.filter((c) => c.is_orphan_employer).length, draft: real.filter(isDraft).length,
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = companies.filter((c) => {
      if (q && !`${c.name ?? ""} ${c.profiles?.email ?? ""} ${c.profiles?.full_name ?? ""} ${c.location ?? ""}`.toLowerCase().includes(q)) return false;
      if (city !== "any" && (c.location || "").split(",")[0].trim() !== city) return false;
      switch (filter) {
        case "all": return !c.is_orphan_employer;
        case "unverified": return !c.is_orphan_employer && !c.is_verified && !isDraft(c);
        case "verified": return c.is_verified;
        case "package": return !!c.package_label;
        case "missing": return c.is_orphan_employer;
        case "draft": return !c.is_orphan_employer && isDraft(c);
      }
    });
    if (sort === "jobs") list.sort((a, b) => (b.jobs_count || 0) - (a.jobs_count || 0));
    if (sort === "apps") list.sort((a, b) => (companyAppCounts[b.id] || 0) - (companyAppCounts[a.id] || 0));
    if (sort === "name") list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return list;
  }, [companies, searchTerm, filter, city, sort, companyAppCounts]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE);

  const startCreateForOwner = (ownerEmail: string | null | undefined) => {
    setNewCompany({ name: "", description: "", industry: "", location: "", website: "", email: "", phone: "", logo_url: "", owner_email: ownerEmail || "" });
    setCreateOpen(true);
  };
  const exportCsv = () => downloadCsv(`jobsal-companies-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["Company", "City", "Owner", "Owner email", "Verified", "Package", "Live jobs", "Applications", "Joined"],
    ...filtered.map((c) => [c.name, c.location, c.profiles?.full_name, c.profiles?.email, c.is_verified ? "yes" : "no", c.package_label || "", c.jobs_count || 0, companyAppCounts[c.id] || 0, String(c.created_at).slice(0, 10)]),
  ]);
  const field = (k: keyof typeof newCompany) => ({ value: newCompany[k], onChange: (e: any) => setNewCompany({ ...newCompany, [k]: e.target.value }) });

  return (
    <AdminPage>
      <PageHeader title="Companies" sub="Employers on jobs.al, their verification and packages."
        actions={<>
          <button type="button" className={btn} onClick={exportCsv}><Download className="h-4 w-4" />Export</button>
          <button type="button" className={btnPrimary} onClick={() => startCreateForOwner("")}><Plus className="h-4 w-4" />Add company</button>
        </>} />
      <StatGrid>
        <StatCard label="Companies" value={counts.all} hint={`+${real.filter((c) => Date.parse(c.created_at) >= since30).length} in the last 30 days`} active={filter === "all"} onClick={() => setFilter("all")} />
        <StatCard label="Waiting for verification" value={counts.unverified} hint={oldestUnverified ? `oldest ${ago(new Date(oldestUnverified).toISOString())}` : "none waiting"} active={filter === "unverified"} onClick={() => setFilter("unverified")} />
        <StatCard label="With a package" value={counts.package} hint={unpaid ? `${unpaid} offer${unpaid === 1 ? "" : "s"} not paid yet` : "no unpaid offers"} active={filter === "package"} onClick={() => setFilter("package")} />
        <StatCard label="Hiring now" value={real.filter((c) => (c.jobs_count || 0) > 0).length} hint="have a live job" onClick={() => { setFilter("all"); setSort("jobs"); }} />
      </StatGrid>

      <Card>
        <Tabs<View> value={filter} onChange={setFilter} tabs={[
          { key: "all", label: "All", count: counts.all }, { key: "unverified", label: "To verify", count: counts.unverified },
          { key: "verified", label: "Verified", count: counts.verified }, { key: "package", label: "With a package", count: counts.package },
          { key: "draft", label: "Drafts", count: counts.draft }, { key: "missing", label: "Employers without a company", count: counts.missing },
        ]} />
        <FilterBar>
          <label className={cn(inputCls, "flex flex-[1_1_240px] items-center gap-2")}>
            <Search className="h-4 w-4 text-muted-foreground" />
            <input value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); if (params.get("q")) setParams({}, { replace: true }); }} placeholder="Search company, owner or city" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
            {searchTerm && <button type="button" aria-label="Clear" onClick={() => { setSearchTerm(""); setParams({}, { replace: true }); }}><X className="h-4 w-4 text-muted-foreground" /></button>}
          </label>
          <Select value={city} onValueChange={setCity}>
            <SelectTrigger className="h-[38px] w-[160px] rounded-[10px]"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="any">City: any</SelectItem>{cities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="h-[38px] w-[170px] rounded-[10px]"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="new">Sort: newest</SelectItem><SelectItem value="jobs">Most live jobs</SelectItem><SelectItem value="apps">Most applications</SelectItem><SelectItem value="name">Name A to Z</SelectItem></SelectContent>
          </Select>
        </FilterBar>
        {loading ? <p className="p-6 text-sm text-muted-foreground">Loading companies…</p> : filtered.length === 0 ? <Empty title="No companies here">Try another search or tab.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className={theadCls}><tr>
                <th className={th}>Company</th><th className={cn(th, "hidden md:table-cell")}>Owner</th><th className={th}>Status</th>
                <th className={cn(th, "hidden lg:table-cell")}>Package</th><th className={cn(th, "hidden sm:table-cell")}>Live jobs</th><th className={cn(th, "hidden sm:table-cell")}>Applied</th><th className={th} />
              </tr></thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className={cn(trCls, !c.is_orphan_employer && "cursor-pointer")} onClick={(e) => { if (c.is_orphan_employer || (e.target as HTMLElement).closest("button,a,[role=menu]")) return; setDetail(c); }}>
                    <td className={td}><Who name={c.name} sub={c.location || (c.is_orphan_employer ? "Signed up as employer" : `joined ${ago(c.created_at)}`)} src={c.logo_url} /></td>
                    <td className={cn(td, "hidden md:table-cell")}>
                      <span className="block max-w-[220px] truncate">{c.profiles?.full_name || "·"}</span>
                      <span className="block max-w-[220px] truncate text-[13px] text-muted-foreground">{c.profiles?.email}{c.team?.length ? ` · +${c.team.length} team` : ""}</span>
                    </td>
                    <td className={td}>{c.is_orphan_employer ? <Tag tone="amber">No company yet</Tag> : c.is_verified ? <Tag tone="green">Verified</Tag> : isDraft(c) ? <Tag>Draft</Tag> : <Tag tone="amber">Not verified</Tag>}</td>
                    <td className={cn(td, "hidden lg:table-cell")}>{c.package_label ? <Tag tone="purple">{c.package_label}</Tag> : <span className="text-[13px] text-muted-foreground">{c.is_orphan_employer ? "·" : "Free"}</span>}</td>
                    <td className={cn(td, "hidden sm:table-cell")}>{c.is_orphan_employer ? "·" : c.jobs_count || 0}</td>
                    <td className={cn(td, "hidden sm:table-cell")}>{c.is_orphan_employer ? "·" : <Link to={`/admin/applications?company=${c.id}`} className="font-semibold text-ink hover:text-brand-red">{companyAppCounts[c.id] ?? 0}</Link>}</td>
                    <td className={cn(td, "whitespace-nowrap text-right")}>
                      {c.is_orphan_employer ? (
                        <button type="button" className={btnSm} onClick={() => startCreateForOwner(c.profiles?.email)}><Plus className="h-3.5 w-3.5" />Create company</button>
                      ) : (<>
                        {!c.is_verified && !isDraft(c) && <button type="button" className={cn(btnSm, "mr-1")} onClick={() => toggleVerification(c.id, false)}><Check className="h-3.5 w-3.5" />Verify</button>}
                        <button type="button" className={btnSm} onClick={() => setDetail(c)}>Manage</button>
                        <DropdownMenu>
                          <DropdownMenuTrigger aria-label="More" className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F1EFEB]"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56">
                            {c.slug && <DropdownMenuItem asChild><a href={`/companies/${c.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Public page</a></DropdownMenuItem>}
                            <DropdownMenuItem asChild><Link to={`/admin/applications?company=${c.id}`}><ClipboardList className="mr-2 h-4 w-4" />Applications</Link></DropdownMenuItem>
                            {c.is_verified && (<><DropdownMenuSeparator /><DropdownMenuItem onClick={() => toggleVerification(c.id, true)}><ShieldOff className="mr-2 h-4 w-4" />Remove verified badge</DropdownMenuItem></>)}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={pages} total={filtered.length} from={(page - 1) * PAGE + 1} to={Math.min(page * PAGE, filtered.length)} onPage={setPage} />
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add a company</DialogTitle>
            <DialogDescription>Create a company profile by hand. Leave the owner email empty to put it under your own admin account.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label htmlFor="c-name">Company name</Label><Input id="c-name" {...field("name")} placeholder="Acme Sh.p.k." /></div>
            <div><Label htmlFor="c-owner">Owner email (optional)</Label><Input id="c-owner" type="email" {...field("owner_email")} placeholder="Must already have a jobs.al account" /></div>
            <div><Label htmlFor="c-desc">Description</Label><Textarea id="c-desc" rows={3} {...field("description")} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="c-industry">Industry</Label><Input id="c-industry" {...field("industry")} /></div>
              <div><Label htmlFor="c-location">City</Label><Input id="c-location" {...field("location")} placeholder="Tirana" /></div>
            </div>
            <div><Label htmlFor="c-website">Website</Label><Input id="c-website" {...field("website")} placeholder="https://" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="c-email">Contact email</Label><Input id="c-email" type="email" {...field("email")} /></div>
              <div><Label htmlFor="c-phone">Phone</Label><Input id="c-phone" {...field("phone")} placeholder="+355" /></div>
            </div>
            <div><Label htmlFor="c-logo">Logo URL</Label><Input id="c-logo" {...field("logo_url")} placeholder="https://" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>Cancel</Button>
            <Button onClick={handleCreateCompany} disabled={creating || !newCompany.name.trim()}>{creating ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Creating…</> : "Create company"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CompanyDetailSheet company={detail} open={!!detail} onOpenChange={(o) => !o && setDetail(null)} onChanged={fetchCompanies} />
    </AdminPage>
  );
}
