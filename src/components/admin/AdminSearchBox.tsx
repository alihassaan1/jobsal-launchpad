import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@/lib/router";
import { Search, Users, Building2, Briefcase, FileText, Loader2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

interface Hit { kind: "user" | "company" | "job" | "invoice"; id: string; title: string; sub?: string; q: string }
const TARGET: Record<Hit["kind"], string> = { user: "/admin/users", company: "/admin/companies", job: "/admin/jobs", invoice: "/admin/invoices" };
const GROUPS: [Hit["kind"], string, React.ComponentType<{ className?: string }>][] = [
  ["user", "Users", Users], ["company", "Companies", Building2], ["job", "Jobs", Briefcase], ["invoice", "Invoices", FileText],
];

/** Top-bar search: results drop down live under the box as you type (no popup window). */
export default function AdminSearchBox() {
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const term = q.trim().replace(/[,()%*\\]/g, " ").trim();
    if (term.length < 2) { setHits([]); setBusy(false); return; }
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const [users, companies, jobs, invoices] = await Promise.all([
        supabase.from("profiles").select("id, email, full_name").or(`email.ilike.${like},full_name.ilike.${like}`).limit(5),
        supabase.from("companies").select("id, name, location").ilike("name", like).limit(5),
        supabase.from("jobs").select("id, title, location").ilike("title", like).order("created_at", { ascending: false }).limit(5),
        supabase.from("invoices").select("id, invoice_number, billing_name, status").or(`invoice_number.ilike.${like},billing_name.ilike.${like}`).limit(4),
      ]);
      if (cancelled) return;
      setHits([
        ...(users.data || []).map((u: any) => ({ kind: "user" as const, id: u.id, title: u.full_name || u.email, sub: u.full_name ? u.email : undefined, q: u.email || u.full_name })),
        ...(companies.data || []).map((c: any) => ({ kind: "company" as const, id: c.id, title: c.name, sub: c.location || undefined, q: c.name })),
        ...(jobs.data || []).map((j: any) => ({ kind: "job" as const, id: j.id, title: j.title, sub: j.location || undefined, q: j.title })),
        ...(invoices.data || []).map((i: any) => ({ kind: "invoice" as const, id: i.id, title: i.invoice_number, sub: [i.billing_name, i.status].filter(Boolean).join(" · "), q: i.invoice_number })),
      ]);
      setActive(0);
      setBusy(false);
    }, 220);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "/" && !/input|textarea|select/i.test((e.target as HTMLElement)?.tagName || "")) { e.preventDefault(); input.current?.focus(); }
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); window.removeEventListener("keydown", key); };
  }, []);

  const ordered = GROUPS.flatMap(([k]) => hits.filter((h) => h.kind === k));
  const go = (h: Hit) => { setOpen(false); setQ(""); input.current?.blur(); navigate(`${TARGET[h.kind]}?q=${encodeURIComponent(h.q)}`); };
  const showList = open && q.trim().length >= 2;

  return (
    <div ref={box} className="relative max-w-[480px] flex-1">
      <label className="flex h-10 items-center gap-2.5 rounded-[10px] border border-border bg-white px-3 text-sm focus-within:border-ink">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          ref={input}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, ordered.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === "Enter" && ordered[active]) { e.preventDefault(); go(ordered[active]); }
            else if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
          }}
          placeholder="Search users, companies, jobs, invoices"
          aria-label="Search the admin"
          role="combobox"
          aria-expanded={showList}
          aria-controls="admin-search-results"
          className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted-foreground"
        />
        {busy ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : q ? (
          <button type="button" aria-label="Clear search" onClick={() => { setQ(""); input.current?.focus(); }} className="text-muted-foreground hover:text-ink"><X className="h-4 w-4" /></button>
        ) : <kbd className="hidden rounded-md bg-[#F1EFEB] px-1.5 text-xs font-semibold text-ink-soft sm:inline">/</kbd>}
      </label>
      {showList && (
        <div id="admin-search-results" role="listbox" className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-[70vh] overflow-y-auto rounded-[14px] border border-border bg-white p-1.5 shadow-[0_20px_40px_-16px_rgba(22,24,29,.3)]">
          {!busy && ordered.length === 0 && <p className="px-3 py-4 text-sm text-muted-foreground">Nothing found for "{q.trim()}".</p>}
          {GROUPS.map(([kind, label, Icon]) => {
            const list = hits.filter((h) => h.kind === kind);
            if (!list.length) return null;
            return (
              <div key={kind} className="py-1">
                <div className="px-3 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{label}</div>
                {list.map((h) => {
                  const i = ordered.indexOf(h);
                  return (
                    <button key={`${kind}-${h.id}`} type="button" role="option" aria-selected={i === active}
                      onMouseEnter={() => setActive(i)} onClick={() => go(h)}
                      className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm", i === active ? "bg-[#F1EFEB]" : "")}>
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium text-ink">{h.title}</span>
                      {h.sub && <span className="ml-auto truncate pl-2 text-xs text-muted-foreground">{h.sub}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
