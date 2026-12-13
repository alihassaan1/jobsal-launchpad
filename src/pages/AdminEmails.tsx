import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useSocialLinks } from "@/hooks/useSocialLinks";
import { toast } from "sonner";
import { Clock, Eye, Loader2, Mail, Search, Send } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EMAILS as LIST, renderEmail } from "@/lib/emailPreview";
const EMAILS = LIST;
type EmailDef = (typeof LIST)[number];
import {
  AdminPage, PageHeader, StatGrid, StatCard, Card, CardHead, Tabs, FilterBar, Tag, Empty, Seg,
  th, td, tableCls, theadCls, trCls, inputCls, btn, btnPrimary, btnSm, ago,
} from "@/components/admin/ui";

type View = "templates" | "log" | "reminders";
const GROUPS = ["Job seekers", "Job alerts", "Employers", "Payments", "Admin"] as const;
const AUD_TONE = { "Job seekers": "blue", Employers: "purple", Subscribers: "green", Admins: "ink" } as const;
const nameOf = (slug: string) => EMAILS.find((e) => e.slug === slug)?.name ?? slug;

export default function AdminEmails() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const social = useSocialLinks() as Record<string, string>;
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<View>((params.get("tab") as View) || "templates");
  const [open, setOpen] = useState<EmailDef | null>(null);
  const [lang, setLang] = useState<"sq" | "en">("sq");
  const [logSearch, setLogSearch] = useState("");
  const [logStatus, setLogStatus] = useState("any");
  const [logTemplate, setLogTemplate] = useState("any");

  const go = (v: View) => { setView(v); setParams(v === "templates" ? {} : { tab: v }, { replace: true }); };

  const since30 = useMemo(() => new Date(Date.now() - 30 * 86400_000).toISOString(), []);
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const { data: stats } = useQuery({
    queryKey: ["email-stats", since30],
    queryFn: async () => {
      const c = (q: any) => q.then((r: any) => r.count ?? 0);
      const base = () => supabase.from("email_logs").select("id", { count: "exact", head: true });
      const [sent30, today_, failed30, alerts30] = await Promise.all([
        c(base().eq("status", "sent").gte("created_at", since30)),
        c(base().eq("status", "sent").gte("created_at", today)),
        c(base().eq("status", "failed").gte("created_at", since30)),
        c(base().eq("status", "sent").in("template_slug", ["weekly-job-alert", "job-match"]).gte("created_at", since30)),
      ]);
      return { sent30, today: today_, failed30, alerts30 };
    },
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery({
    queryKey: ["email-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("email_logs")
        .select("id, email_to, subject, template_slug, status, error_message, created_at, sent_at, opened_at, profiles:user_id (full_name)")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data as any[];
    },
  });

  const lastSent = useMemo(() => {
    const m: Record<string, string> = {};
    logs.forEach((l) => { if (l.status === "sent" && !m[l.template_slug]) m[l.template_slug] = l.created_at; });
    return m;
  }, [logs]);

  const sendTest = useMutation({
    mutationFn: async (def: EmailDef) => {
      if (!user?.email) throw new Error("Your account has no email address");
      const { data, error } = await supabase.functions.invoke("send-email", {
        body: { to: user.email, templateSlug: def.slug, data: { ...def.sample, language: def.to === "Admins" ? "en" : lang } },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
    },
    onSuccess: () => { toast.success(`Test sent to ${user?.email}`); qc.invalidateQueries({ queryKey: ["email-logs"] }); qc.invalidateQueries({ queryKey: ["email-stats"] }); },
    onError: (e: any) => toast.error(`Could not send: ${e.message}`),
  });

  const runReminders = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("scheduled-email-reminders");
      if (error) throw error;
      return data as any;
    },
    onSuccess: (d) => { toast.success(`Reminders done. Sent ${d?.results?.emailsSent ?? 0}, skipped ${d?.results?.skipped ?? 0}.`); qc.invalidateQueries({ queryKey: ["email-logs"] }); },
    onError: (e: any) => toast.error(`Could not run reminders: ${e.message}`),
  });

  const preview = useMemo(() => (open ? renderEmail(open, lang, social) : null), [open, lang, social]);

  const shownLogs = logs.filter((l) => {
    if (logStatus !== "any" && l.status !== logStatus) return false;
    if (logTemplate !== "any" && l.template_slug !== logTemplate) return false;
    const q = logSearch.trim().toLowerCase();
    return !q || `${l.email_to} ${l.subject} ${l.profiles?.full_name ?? ""}`.toLowerCase().includes(q);
  });
  const reminderSlugs = ["resume-reminder-1", "resume-reminder-2", "resume-reminder-final", "profile-incomplete", "reactivation"];
  const reminderLogs = logs.filter((l) => reminderSlugs.includes(l.template_slug));

  return (
    <AdminPage>
      <PageHeader title="Emails" sub="Every email Jobs.al sends, what it looks like, and what went out." />
      <StatGrid>
        <StatCard label="Sent, last 30 days" value={(stats?.sent30 ?? 0).toLocaleString("en-US")} hint={`${stats?.today ?? 0} today`} onClick={() => go("log")} />
        <StatCard label="Job alerts, 30 days" value={(stats?.alerts30 ?? 0).toLocaleString("en-US")} hint="weekly alerts and CV matches" />
        <StatCard label="Failed, 30 days" value={stats?.failed30 ?? 0} hint={stats?.failed30 ? "see the sent log" : "all delivered to the provider"} onClick={() => { setLogStatus("failed"); go("log"); }} />
        <StatCard label="Email templates" value={EMAILS.length} hint="in Albanian, some also in English" onClick={() => go("templates")} />
      </StatGrid>

      <Card>
        <Tabs value={view} onChange={go} tabs={[
          { key: "templates", label: "Templates", count: EMAILS.length },
          { key: "log", label: "Sent log", count: logs.length },
          { key: "reminders", label: "Reminders" },
        ]} />

        {view === "templates" && (
          <div className="space-y-7 p-4 sm:p-5">
            {GROUPS.map((g) => {
              const items = EMAILS.filter((e) => e.group === g);
              if (!items.length) return null;
              return (
                <section key={g}>
                  <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">{g}</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((e) => (
                      <div key={e.slug} className="flex flex-col rounded-2xl border border-border bg-white p-4">
                        <div className="flex items-start gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FBEDEE] text-brand-red"><Mail className="h-[18px] w-[18px]" /></span>
                          <div className="min-w-0">
                            <strong className="block text-[15px] leading-snug text-ink">{e.name}</strong>
                            <span className="text-[13px] text-muted-foreground">{e.when}</span>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <Tag tone={AUD_TONE[e.to]}>{e.to}</Tag>
                          {e.bilingual ? <Tag>SQ + EN</Tag> : e.langs.map((l) => <Tag key={l}>{l}</Tag>)}
                          {lastSent[e.slug] && <span className="ml-auto text-xs text-muted-foreground">last sent {ago(lastSent[e.slug])}</span>}
                        </div>
                        <div className="mt-4 flex gap-2">
                          <button type="button" className={btnSm} onClick={() => { setLang(e.to === "Admins" ? "en" : "sq"); setOpen(e); }}><Eye className="h-3.5 w-3.5" />Preview</button>
                          <button type="button" className={btnSm} disabled={sendTest.isPending} onClick={() => sendTest.mutate(e)}>
                            {sendTest.isPending && sendTest.variables?.slug === e.slug ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}Send me a test
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {view === "log" && (
          <>
            <FilterBar>
              <label className={cn(inputCls, "flex flex-[1_1_240px] items-center gap-2")}>
                <Search className="h-4 w-4 text-muted-foreground" />
                <input value={logSearch} onChange={(e) => setLogSearch(e.target.value)} placeholder="Search recipient or subject" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
              </label>
              <Select value={logTemplate} onValueChange={setLogTemplate}>
                <SelectTrigger className="h-[38px] w-[210px] rounded-[10px]"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="any">Email: any</SelectItem>{EMAILS.map((e) => <SelectItem key={e.slug} value={e.slug}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={logStatus} onValueChange={setLogStatus}>
                <SelectTrigger className="h-[38px] w-[150px] rounded-[10px]"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="any">Status: any</SelectItem><SelectItem value="sent">Sent</SelectItem><SelectItem value="failed">Failed</SelectItem></SelectContent>
              </Select>
            </FilterBar>
            {logsLoading ? <p className="p-6 text-sm text-muted-foreground">Loading…</p> : shownLogs.length === 0 ? <Empty title="Nothing in the log">Try another filter.</Empty> : (
              <div className="overflow-x-auto">
                <table className={tableCls}>
                  <thead className={theadCls}><tr><th className={th}>Recipient</th><th className={th}>Email</th><th className={cn(th, "hidden lg:table-cell")}>Subject</th><th className={th}>Status</th><th className={cn(th, "text-right")}>When</th></tr></thead>
                  <tbody>
                    {shownLogs.slice(0, 150).map((l) => (
                      <tr key={l.id} className={trCls}>
                        <td className={cn(td, "max-w-[240px]")}><strong className="block truncate text-ink">{l.profiles?.full_name || l.email_to}</strong>{l.profiles?.full_name && <span className="block truncate text-[13px] text-muted-foreground">{l.email_to}</span>}</td>
                        <td className={cn(td, "whitespace-nowrap")}>{nameOf(l.template_slug)}</td>
                        <td className={cn(td, "hidden max-w-[320px] truncate text-muted-foreground lg:table-cell")}>{l.subject}</td>
                        <td className={td}>{l.status === "sent" ? <Tag tone="green">Sent</Tag> : l.status === "failed" ? <Tag tone="red"><span title={l.error_message ?? ""}>Failed</span></Tag> : <Tag>{l.status}</Tag>}</td>
                        <td className={cn(td, "whitespace-nowrap text-right text-muted-foreground")}>{ago(l.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {shownLogs.length > 150 && <p className="border-t border-border px-4 py-3 text-[13px] text-muted-foreground">Showing the latest 150 of {shownLogs.length}.</p>}
              </div>
            )}
          </>
        )}

        {view === "reminders" && (
          <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[1fr_1.4fr]">
            <div className="rounded-2xl border border-border p-5">
              <h3 className="font-display text-lg font-bold text-ink">CV and profile reminders</h3>
              <p className="mt-1 text-sm text-muted-foreground">Runs on its own every day. Each job seeker gets each reminder at most once.</p>
              <ol className="mt-4 space-y-2.5 text-sm">
                {[["Day 3", "CV reminder (day 3)"], ["Day 7", "CV reminder (day 7)"], ["Day 14", "CV reminder (last)"], ["Has a CV", "Finish your profile"], ["Away 30+ days", "We missed you"]].map(([d, n]) => (
                  <li key={d} className="flex items-center gap-3"><Tag className="min-w-[96px] justify-center">{d}</Tag><span className="text-ink">{n}</span></li>
                ))}
              </ol>
              <button type="button" className={cn(btnPrimary, "mt-5")} disabled={runReminders.isPending} onClick={() => runReminders.mutate()}>
                {runReminders.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}Run reminders now
              </button>
            </div>
            <div className="rounded-2xl border border-border">
              <CardHead title="Recent reminders" />
              {reminderLogs.length === 0 ? <Empty title="No reminders sent yet" /> : (
                <ul>
                  {reminderLogs.slice(0, 12).map((l) => (
                    <li key={l.id} className="flex items-center gap-3 border-t border-border px-4 py-2.5 text-sm">
                      <span className="min-w-0 flex-1 truncate text-ink">{l.profiles?.full_name || l.email_to}</span>
                      <span className="hidden text-muted-foreground sm:inline">{nameOf(l.template_slug)}</span>
                      <span className="w-20 text-right text-[13px] text-muted-foreground">{ago(l.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Card>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[720px]">
          {open && preview && (
            <>
              <SheetHeader className="border-b border-border p-5 text-left">
                <SheetTitle className="font-display text-xl">{open.name}</SheetTitle>
                <p className="text-[13px] text-muted-foreground">{open.when} · to {open.to.toLowerCase()}</p>
                <p className="mt-1 truncate text-sm text-ink"><span className="text-muted-foreground">Subject: </span>{preview.subject}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {open.switchable && <Seg value={lang} onChange={setLang} options={[{ key: "sq", label: "Shqip" }, { key: "en", label: "English" }]} />}
                  <button type="button" className={btn} disabled={sendTest.isPending} onClick={() => sendTest.mutate(open)}>
                    {sendTest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Send me a test
                  </button>
                </div>
                {!open.switchable && <p className="mt-2 text-[13px] text-muted-foreground">{open.to === "Admins" ? "Sent in English." : open.bilingual ? "Written in Albanian with English underneath, in one email." : "Sent in Albanian."}</p>}
              </SheetHeader>
              <iframe title="Email preview" srcDoc={preview.html} sandbox="allow-popups" className="min-h-0 w-full flex-1 bg-[#F1EFEB]" />
            </>
          )}
        </SheetContent>
      </Sheet>
    </AdminPage>
  );
}
