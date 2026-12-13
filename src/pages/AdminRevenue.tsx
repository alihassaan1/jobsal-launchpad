import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Link } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { PAYPAL_PRODUCTS } from "../../supabase/functions/paypal-checkout/products";
import { eur } from "@/lib/pricingConfig";
import { downloadCsv } from "@/lib/adminFiles";
import {
  AdminPage, PageHeader, StatGrid, StatCard, Card, CardHead, Tabs, Tag, Empty, Seg,
  th, td, tableCls, theadCls, trCls, btn, fmtDay, type Tone,
} from "@/components/admin/ui";
import { cn } from "@/lib/utils";

type Env = "live" | "sandbox";
type View = "all" | "paid" | "open" | "failed";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const stateOf = (o: any): { key: Exclude<View, "all"> | "refunded"; label: string; tone: Tone } => {
  const s = String(o.status || "").toLowerCase();
  if (s.includes("refund")) return { key: "refunded", label: "Refunded", tone: "gray" };
  if (o.captured_at || s === "completed") return { key: "paid", label: "Paid", tone: "green" };
  if (["failed", "voided", "declined", "denied"].includes(s)) return { key: "failed", label: "Failed", tone: "red" };
  return { key: "open", label: "Checkout not finished", tone: "amber" };
};
const productName = (o: any) => {
  if (o.client_offer_id) return "Private package";
  const p = PAYPAL_PRODUCTS[o.product_key as keyof typeof PAYPAL_PRODUCTS];
  return (p?.name || o.product_key || "Payment") + (o.urgent ? " + urgent" : "");
};
const groupOf = (o: any) => {
  if (o.client_offer_id) return "Private packages";
  const kind = PAYPAL_PRODUCTS[o.product_key as keyof typeof PAYPAL_PRODUCTS]?.kind;
  return kind === "subscription" ? "Monthly packages" : kind === "client_package" ? "Private packages" : "Single job listings";
};

export default function AdminRevenue() {
  const [env, setEnv] = useState<Env>("live");
  const [view, setView] = useState<View>("all");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-payments"],
    queryFn: async () => {
      const [orders, offers] = await Promise.all([
        supabase.from("paypal_orders").select("*").order("created_at", { ascending: false }).limit(5000),
        supabase.from("client_package_offers").select("amount_cents, status, offer_expires_at").eq("status", "offered"),
      ]);
      const list = (orders.data || []) as any[];
      const userIds = [...new Set(list.map((o) => o.user_id).filter(Boolean))];
      const offerIds = [...new Set(list.map((o) => o.client_offer_id).filter(Boolean))];
      const orderIds = list.map((o) => o.paypal_order_id).filter(Boolean);
      const [profiles, companies, offerRows, invoices] = await Promise.all([
        userIds.length ? supabase.from("profiles").select("id, email, full_name").in("id", userIds) : Promise.resolve({ data: [] as any[] }),
        userIds.length ? supabase.from("companies").select("id, name, owner_id").in("owner_id", userIds) : Promise.resolve({ data: [] as any[] }),
        offerIds.length ? supabase.from("client_package_offers").select("id, package_name").in("id", offerIds) : Promise.resolve({ data: [] as any[] }),
        orderIds.length ? supabase.from("invoices").select("id, invoice_number, payment_reference").in("payment_reference", orderIds) : Promise.resolve({ data: [] as any[] }),
      ]);
      const live = Date.now();
      const waiting = ((offers.data || []) as any[]).filter((o) => Date.parse(o.offer_expires_at) > live);
      return {
        orders: list.map((o) => ({
          ...o,
          who: (companies.data || []).find((c: any) => c.owner_id === o.user_id)?.name
            || (profiles.data || []).find((p: any) => p.id === o.user_id)?.full_name
            || (profiles.data || []).find((p: any) => p.id === o.user_id)?.email || "Unknown",
          what: o.client_offer_id ? ((offerRows.data || []).find((x: any) => x.id === o.client_offer_id)?.package_name || "Private package") : productName(o),
          invoice: (invoices.data || []).find((i: any) => i.payment_reference === o.paypal_order_id) || null,
        })),
        waitingCents: waiting.reduce((s, o) => s + o.amount_cents, 0), waitingCount: waiting.length,
      };
    },
  });

  const orders = useMemo(() => (data?.orders ?? []).filter((o: any) => (env === "live" ? o.environment !== "sandbox" : o.environment === "sandbox")), [data, env]);
  const paid = orders.filter((o: any) => stateOf(o).key === "paid");
  const when = (o: any) => Date.parse(o.captured_at || o.created_at);
  const now = new Date();
  const sum = (l: any[]) => l.reduce((s, o) => s + (o.amount_cents || 0), 0);
  const thisMonth = paid.filter((o) => { const d = new Date(when(o)); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); });
  const last30 = paid.filter((o) => when(o) >= Date.now() - 30 * 864e5);
  const prev30 = paid.filter((o) => when(o) < Date.now() - 30 * 864e5 && when(o) >= Date.now() - 60 * 864e5);
  const thisYear = paid.filter((o) => new Date(when(o)).getFullYear() === now.getFullYear());
  const months = MONTHS.map((m, i) => ({ m, v: thisYear.filter((o) => new Date(when(o)).getMonth() === i).reduce((s, o) => s + o.amount_cents, 0) }));
  const maxMonth = Math.max(1, ...months.map((x) => x.v));
  const groups = ["Private packages", "Monthly packages", "Single job listings"].map((g) => ({ g, v: sum(paid.filter((o) => groupOf(o) === g)) }));
  const maxGroup = Math.max(1, ...groups.map((x) => x.v));

  const counts = { all: orders.length, paid: paid.length, open: orders.filter((o) => stateOf(o).key === "open").length, failed: orders.filter((o) => ["failed", "refunded"].includes(stateOf(o).key)).length };
  const shown = orders.filter((o) => view === "all" || (view === "failed" ? ["failed", "refunded"].includes(stateOf(o).key) : stateOf(o).key === view));
  const diff = sum(last30) - sum(prev30);

  const exportCsv = () => downloadCsv(`jobsal-payments-${env}-${now.toISOString().slice(0, 10)}.csv`, [
    ["Date", "Company or person", "What", "Amount (EUR)", "Status", "PayPal order", "Invoice"],
    ...orders.map((o) => [String(o.captured_at || o.created_at).slice(0, 10), o.who, o.what, (o.amount_cents / 100).toFixed(2), stateOf(o).label, o.paypal_order_id, o.invoice?.invoice_number || ""]),
  ]);

  return (
    <AdminPage>
      <PageHeader title="Payments" sub="Money received through PayPal. Test payments are kept apart."
        actions={<>
          <Seg<Env> value={env} onChange={setEnv} options={[{ key: "live", label: "Live" }, { key: "sandbox", label: "Test (sandbox)" }]} />
          <button type="button" className={btn} onClick={exportCsv}><Download className="h-4 w-4" />Export CSV</button>
        </>} />
      <StatGrid>
        <StatCard label="Received this month" value={eur(sum(thisMonth))} hint={`${thisMonth.length} payment${thisMonth.length === 1 ? "" : "s"}`} />
        <StatCard label="Last 30 days" value={eur(sum(last30))} hint={`${diff >= 0 ? "+" : "−"}${eur(Math.abs(diff))} vs previous 30 days`} />
        <StatCard label="This year" value={eur(sum(thisYear))} hint="since 1 January" />
        <StatCard label="Waiting" value={eur(data?.waitingCents ?? 0)} hint={`${data?.waitingCount ?? 0} offer${data?.waitingCount === 1 ? "" : "s"} sent, not paid`} to="/admin/subscriptions" />
      </StatGrid>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="px-[22px] py-5">
          <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Received by month</h2><span className="text-[13px] text-muted-foreground">{now.getFullYear()}</span></div>
          <div className="mt-3 flex h-[190px] items-end gap-1.5 sm:gap-2.5">
            {months.map((x, i) => (
              <div key={x.m} className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <span className="pointer-events-none absolute -top-1 z-10 hidden whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-semibold text-white group-hover:block">{x.m}: {eur(x.v)}</span>
                <div className={cn("w-full max-w-[42px] rounded-t-lg rounded-b-[3px]", i === now.getMonth() ? "bg-brand-red" : "bg-[#D8D5CF]")} style={{ height: `${Math.max(4, (x.v / maxMonth) * 160)}px` }} />
                <span className="text-[11px] text-muted-foreground sm:text-[13px]">{x.m}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="flex flex-col gap-3.5 px-[22px] py-5">
          <h2 className="font-display text-lg font-bold">By product</h2>
          {groups.map((x, i) => (
            <div key={x.g} className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm"><span>{x.g}</span><strong>{eur(x.v)}</strong></div>
              <div className="h-2 rounded-full bg-[#F1EFEB]"><div className="h-full rounded-full" style={{ width: `${(x.v / maxGroup) * 100}%`, background: ["#16181D", "#CF1F2A", "#B8B3AA"][i] }} /></div>
            </div>
          ))}
          {paid.length === 0 && <p className="text-[13px] text-muted-foreground">No {env === "live" ? "live" : "test"} payments yet.</p>}
        </Card>
      </div>

      <Card>
        <CardHead title="All payments" className="pb-1" />
        <Tabs<View> value={view} onChange={setView} tabs={[
          { key: "all", label: "All", count: counts.all }, { key: "paid", label: "Paid", count: counts.paid },
          { key: "open", label: "Checkout not finished", count: counts.open }, { key: "failed", label: "Failed or refunded", count: counts.failed },
        ]} />
        {isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading payments…</p> : shown.length === 0 ? (
          <Empty title={env === "live" ? "No payments yet" : "No test payments"}>Payments made through PayPal appear here with a link to their invoice.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className={theadCls}><tr><th className={th}>Date</th><th className={th}>Company</th><th className={cn(th, "hidden sm:table-cell")}>What they bought</th><th className={th}>Amount</th><th className={th}>Status</th><th className={cn(th, "hidden md:table-cell")}>Invoice</th></tr></thead>
              <tbody>
                {shown.map((o) => {
                  const st = stateOf(o);
                  return (
                    <tr key={o.id} className={trCls}>
                      <td className={cn(td, "whitespace-nowrap text-muted-foreground")}>{fmtDay(o.captured_at || o.created_at)}</td>
                      <td className={td}><strong className="block max-w-[220px] truncate">{o.who}</strong></td>
                      <td className={cn(td, "hidden sm:table-cell")}>{o.what}</td>
                      <td className={cn(td, "whitespace-nowrap font-semibold")}>{eur(o.amount_cents)}</td>
                      <td className={td}><Tag tone={st.tone}>{st.label}</Tag></td>
                      <td className={cn(td, "hidden md:table-cell")}>{o.invoice ? <Link to={`/admin/invoices?q=${encodeURIComponent(o.invoice.invoice_number)}`} className="font-semibold text-brand-red hover:text-brand-dark">{o.invoice.invoice_number}</Link> : <span className="text-muted-foreground">·</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AdminPage>
  );
}
