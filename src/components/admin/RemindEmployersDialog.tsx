import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export interface ReminderTarget { companyId: string; companyName: string; unread: number; oldestDays: number }

interface Row extends ReminderTarget { email: string | null; employerName: string | null; skip?: string; checked: boolean }

// Kastrati Group companies are only contacted when Ali decides, so they start unticked.
const HOLD = /\b(kastrati|albsig|eurosig|tia|dgm)\b/i;

/**
 * Emails each company owner a short nudge about applications nobody has opened yet
 * ("employer-unread-reminder" template). Admin picks who gets it before anything is sent.
 */
export default function RemindEmployersDialog({ open, onOpenChange, targets }: { open: boolean; onOpenChange: (o: boolean) => void; targets: ReminderTarget[] }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) { setRows(null); return; }
    (async () => {
      const ids = targets.map((t) => t.companyId);
      const { data: companies } = await supabase.from("companies").select("id, owner_id, email").in("id", ids);
      const ownerIds = [...new Set((companies || []).map((c: any) => c.owner_id).filter(Boolean))];
      const [{ data: profiles }, { data: admins }] = await Promise.all([
        ownerIds.length ? supabase.from("profiles").select("id, email, full_name").in("id", ownerIds) : Promise.resolve({ data: [] as any[] }),
        ownerIds.length ? supabase.from("user_roles").select("user_id").eq("role", "admin").in("user_id", ownerIds) : Promise.resolve({ data: [] as any[] }),
      ]);
      const adminSet = new Set((admins || []).map((a: any) => a.user_id));
      setRows(targets.map((t) => {
        const c = (companies || []).find((x: any) => x.id === t.companyId);
        const owner = (profiles || []).find((p: any) => p.id === c?.owner_id);
        const email = owner?.email || c?.email || null;
        const skip = !email ? "No email on file" : c?.owner_id && adminSet.has(c.owner_id) ? "Owned by an admin account" : undefined;
        return { ...t, email, employerName: owner?.full_name || null, skip, checked: !skip && !HOLD.test(t.companyName) };
      }));
    })();
  }, [open, targets]);

  const selected = (rows || []).filter((r) => r.checked && !r.skip);

  const send = async () => {
    setSending(true);
    let ok = 0;
    for (const r of selected) {
      const { error } = await supabase.functions.invoke("send-email", {
        body: {
          to: r.email,
          templateSlug: "employer-unread-reminder",
          data: { companyName: r.companyName, employerName: r.employerName || "", count: String(r.unread), oldestDays: String(r.oldestDays) },
        },
      });
      if (error) toast.error(`Could not email ${r.companyName}`); else ok++;
      await new Promise((res) => setTimeout(res, 400));
    }
    setSending(false);
    if (ok) toast.success(`Reminder sent to ${ok} ${ok === 1 ? "employer" : "employers"}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !sending && onOpenChange(o)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Remind employers</DialogTitle>
          <DialogDescription>
            Each ticked company owner gets one email (in Albanian, with an English line) saying how many applications are waiting, with a link to their dashboard.
          </DialogDescription>
        </DialogHeader>
        {!rows ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : (
          <div className="max-h-[50vh] divide-y divide-border overflow-y-auto rounded-xl border border-border">
            {rows.map((r, i) => (
              <label key={r.companyId} className={`flex items-center gap-3 px-4 py-3 ${r.skip ? "opacity-60" : "cursor-pointer"}`}>
                <Checkbox
                  checked={r.checked && !r.skip}
                  disabled={!!r.skip || sending}
                  onCheckedChange={(v) => setRows((cur) => cur!.map((x, j) => (j === i ? { ...x, checked: !!v } : x)))}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{r.companyName}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {r.skip || r.email}
                    {!r.skip && HOLD.test(r.companyName) && " · Kastrati Group, unticked by default"}
                  </span>
                </span>
                <span className="whitespace-nowrap text-xs font-semibold text-ink-soft">
                  {r.unread} unread{r.oldestDays > 0 ? ` · ${r.oldestDays}d` : ""}
                </span>
              </label>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>Cancel</Button>
          <Button onClick={send} disabled={sending || !selected.length} className="bg-brand-red hover:bg-brand-dark">
            {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Send {selected.length || ""} {selected.length === 1 ? "reminder" : "reminders"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
