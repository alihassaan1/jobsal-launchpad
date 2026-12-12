import { useEffect, useState } from "react";
import { useNavigate } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Users, Building2, Briefcase, FileText, Loader2 } from "lucide-react";

interface Hit { kind: "user" | "company" | "job" | "invoice"; id: string; title: string; sub?: string; q: string }

const TARGET: Record<Hit["kind"], string> = {
  user: "/admin/users",
  company: "/admin/companies",
  job: "/admin/jobs",
  invoice: "/admin/invoices",
};

/** Admin-wide search (Ctrl K): users, companies, jobs and invoices. Opens the matching admin list filtered to the result. */
export default function AdminSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); return; }
    // PostgREST "or" filters use commas and parentheses as syntax.
    const safe = term.replace(/[,()%*]/g, " ").trim();
    if (!safe) { setHits([]); return; }
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(async () => {
      const like = `%${safe}%`;
      const [users, companies, jobs, invoices] = await Promise.all([
        supabase.from("profiles").select("id, email, full_name").or(`email.ilike.${like},full_name.ilike.${like}`).limit(5),
        supabase.from("companies").select("id, name, location").ilike("name", like).limit(5),
        supabase.from("jobs").select("id, title, location").ilike("title", like).order("created_at", { ascending: false }).limit(5),
        supabase.from("invoices").select("id, invoice_number, billing_name, status").or(`invoice_number.ilike.${like},billing_name.ilike.${like}`).limit(5),
      ]);
      if (cancelled) return;
      setHits([
        ...(users.data || []).map((u: any) => ({ kind: "user" as const, id: u.id, title: u.full_name || u.email, sub: u.full_name ? u.email : undefined, q: u.email || u.full_name })),
        ...(companies.data || []).map((c: any) => ({ kind: "company" as const, id: c.id, title: c.name, sub: c.location || undefined, q: c.name })),
        ...(jobs.data || []).map((j: any) => ({ kind: "job" as const, id: j.id, title: j.title, sub: j.location || undefined, q: j.title })),
        ...(invoices.data || []).map((i: any) => ({ kind: "invoice" as const, id: i.id, title: i.invoice_number, sub: [i.billing_name, i.status].filter(Boolean).join(" · "), q: i.invoice_number })),
      ]);
      setBusy(false);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  useEffect(() => { if (!open) { setQ(""); setHits([]); } }, [open]);

  const go = (h: Hit) => {
    onOpenChange(false);
    navigate(`${TARGET[h.kind]}?q=${encodeURIComponent(h.q)}`);
  };

  const group = (kind: Hit["kind"], heading: string, Icon: React.ComponentType<{ className?: string }>) => {
    const list = hits.filter((h) => h.kind === kind);
    if (!list.length) return null;
    return (
      <CommandGroup heading={heading}>
        {list.map((h) => (
          <CommandItem key={`${kind}-${h.id}`} value={`${kind}-${h.id}-${h.title}`} onSelect={() => go(h)}>
            <Icon className="mr-2 h-4 w-4 text-muted-foreground" />
            <span className="truncate">{h.title}</span>
            {h.sub && <span className="ml-2 truncate text-xs text-muted-foreground">{h.sub}</span>}
          </CommandItem>
        ))}
      </CommandGroup>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[20%] translate-y-0 overflow-hidden p-0 shadow-lg">
      <DialogTitle className="sr-only">Search</DialogTitle>
      {/* Results come from the database, so the list is not filtered again client-side. */}
      <Command shouldFilter={false} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5">
      <CommandInput placeholder="Search users, companies, jobs, invoices" value={q} onValueChange={setQ} />
      <CommandList>
        {q.trim().length < 2 ? (
          <div className="px-4 py-6 text-center text-sm text-muted-foreground">Type at least two letters.</div>
        ) : busy && !hits.length ? (
          <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
        ) : (
          <>
            {!busy && !hits.length && <CommandEmpty>No results.</CommandEmpty>}
            {group("user", "Users", Users)}
            {group("company", "Companies", Building2)}
            {group("job", "Jobs", Briefcase)}
            {group("invoice", "Invoices", FileText)}
          </>
        )}
      </CommandList>
      </Command>
      </DialogContent>
    </Dialog>
  );
}
