import { useMemo, useState } from "react";
import { Link, Navigate } from "@/lib/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, FileText, MoreHorizontal, Ban } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import CreatePackageDialog from "@/components/admin/CreatePackageDialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { MONTHLY_PACKAGES, LISTING_OPTIONS, URGENT_ADDON, eur, CORPORATE_PACKAGES } from "@/lib/pricingConfig";
import { PAYPAL_PRODUCTS } from "../../supabase/functions/paypal-checkout/products";

type Offer = {
  id: string; company_id: string; package_name: string | null; product_key: string; amount_cents: number;
  credit_limit: number; credits_used: number; duration_months: number; starts_at: string; expires_at: string;
  offer_expires_at: string; status: string; paid_at: string | null; pay_token: string | null; created_at: string;
};
type View = "all" | "waiting" | "paid" | "expired" | "withdrawn";
type State = { key: Exclude<View, "all">; label: string; tone: string };

const day = (v: string | null) => (v ? new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

function stateOf(o: Offer): State {
  const now = Date.now();
  if (o.status === "revoked") return { key: "withdrawn", label: "Withdrawn", tone: "bg-[#F1EFEB] text-[#4A4F59]" };
  if (o.status === "paid") {
    const ended = now > Date.parse(o.expires_at) || o.credits_used >= o.credit_limit;
    return ended ? { key: "paid", label: "Paid · ended", tone: "bg-[#F1EFEB] text-[#4A4F59]" } : { key: "paid", label: "Paid · active", tone: "bg-[#E3F2EA] text-[#1E6B47]" };
  }
  if (now > Date.parse(o.offer_expires_at)) return { key: "expired", label: "Offer expired", tone: "bg-[#F1EFEB] text-[#4A4F59]" };
  return { key: "waiting", label: "Waiting for payment", tone: "bg-[#E2ECF8] text-[#1F5FA8]" };
}

function PriceCard({ name, price, unit, lines, dark, tag }: { name: string; price: string; unit: string; lines: string; dark?: boolean; tag?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-[18px] border p-[18px]", dark ? "border-ink bg-ink text-white" : "border-border bg-white text-ink")}>
      <span className={cn("flex items-center justify-between gap-2 text-[13px] font-semibold", dark ? "text-[#B8B3AA]" : "text-muted-foreground")}>
        {name}
        {tag && <span className={cn("rounded-md px-2 py-0.5 text-[11px]", dark ? "bg-white/15 text-white" : "bg-[#FCEDEE] text-brand-red")}>{tag}</span>}
      </span>
      <strong className="font-display text-[28px] leading-none tracking-[-0.5px]">
        {price}<span className={cn("ml-1 text-sm font-medium", dark ? "text-[#B8B3AA]" : "text-muted-foreground")}>{unit}</span>
      </strong>
      <span className={cn("text-[13px] leading-relaxed", dark ? "text-[#B8B3AA]" : "text-muted-foreground")}>{lines}</span>
    </div>
  );
}

const featuredText = (days: number) => (days >= 30 ? "Featured all 30 days" : days > 0 ? `Live 30 days, featured for ${days}` : "Live 30 days");

export default function AdminSubscriptions() {
  const { userRole, loading } = useAuth();
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>("all");
  const [withdraw, setWithdraw] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);
  const isAdmin = userRole === "admin";

  const { data: config } = useQuery({
    queryKey: ["admin-paypal-config"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("paypal-checkout", { body: { action: "config" } });
      if (error || data?.error) throw new Error("PayPal configuration unavailable");
      return data as { env: string };
    },
  });
  const { data: offers = [], isLoading } = useQuery({
    queryKey: ["client-package-offers", "admin-page"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("client_package_offers").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Offer[];
    },
  });
  const { data: companies = [] } = useQuery({
    queryKey: ["client-offer-companies"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("companies").select("id, name, slug, owner_id").not("owner_id", "is", null).order("name").limit(1000);
      if (error) throw error;
      return data ?? [];
    },
  });
  const companyOf = (id: string) => companies.find((c) => c.id === id);

  const counts = useMemo(() => {
    const c = { all: 0, waiting: 0, paid: 0, expired: 0, withdrawn: 0 } as Record<View, number>;
    offers.forEach((o) => { const k = stateOf(o).key; c[k]++; if (k !== "withdrawn") c.all++; });
    return c;
  }, [offers]);
  const shown = offers.filter((o) => { const k = stateOf(o).key; return view === "all" ? k !== "withdrawn" : k === view; });

  if (loading) return <div className="p-6" />;
  if (!isAdmin) return <Navigate to="/" replace />;

  const copyPayLink = async (o: Offer) => {
    if (!o.pay_token) { toast.error("This offer has no pay link"); return; }
    await navigator.clipboard.writeText(`https://jobs.al/pay/${o.id}?t=${o.pay_token}`);
    toast.success("Pay link copied. The employer can pay without signing in.");
  };
  const confirmWithdraw = async () => {
    if (!withdraw) return;
    setBusy(true);
    const { error } = await supabase.rpc("admin_revoke_client_offer" as never, { _offer_id: withdraw.id } as never);
    setBusy(false);
    if (error) { toast.error(error.message || "Could not withdraw the offer"); return; }
    toast.success("Offer withdrawn");
    setWithdraw(null);
    queryClient.invalidateQueries({ queryKey: ["client-package-offers"] });
  };

  const tabs: [View, string][] = [["all", "All"], ["waiting", "Waiting for payment"], ["paid", "Paid"], ["expired", "Expired"], ["withdrawn", "Withdrawn"]];

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 pb-12 pt-7 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[38px] font-bold leading-tight tracking-[-0.8px] text-ink">Packages &amp; offers</h1>
          <p className="mt-1.5 max-w-[640px] text-[15px] text-muted-foreground">
            Public prices come from the PayPal price list. Private offers are made for one company.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {config && (
            <span className={cn("rounded-lg px-2.5 py-1 text-xs font-semibold", config.env === "live" ? "bg-[#E3F2EA] text-[#1E6B47]" : "bg-[#FFF3DF] text-[#8A5300]")}>
              PayPal · {config.env === "live" ? "live payments" : "test payments"}
            </span>
          )}
          <CreatePackageDialog companies={companies} />
        </div>
      </div>

      <section className="overflow-hidden rounded-[18px] border border-border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-1 pt-[18px]">
          <h2 className="font-display text-lg font-bold">Private offers</h2>
          <span className="text-[13px] text-muted-foreground">Price and dates are locked once sent</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-b border-border px-2 [scrollbar-width:none]">
          {tabs.map(([key, label]) => (
            <button key={key} type="button" onClick={() => setView(key)}
              className={cn("-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-3 text-sm font-semibold", view === key ? "border-ink text-ink" : "border-transparent text-muted-foreground hover:text-ink")}>
              {label}<span className="rounded-full bg-[#F1EFEB] px-[7px] py-px text-xs font-semibold text-[#4A4F59]">{counts[key]}</span>
            </button>
          ))}
        </nav>
        {isLoading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading…</p>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <strong className="font-display text-lg">{view === "all" ? "No private offers yet" : "Nothing here"}</strong>
            <p className="max-w-[440px] text-sm text-muted-foreground">
              {view === "all" ? "When a company agrees a quotation, create an offer. They get an email and can pay by PayPal or card." : "No offers in this group."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[#FBFAF8] text-left text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                  <th className="px-4 py-2.5">Company</th><th className="px-4 py-2.5">Package</th><th className="px-4 py-2.5">Price</th>
                  <th className="hidden px-4 py-2.5 md:table-cell">Includes</th><th className="px-4 py-2.5">Status</th>
                  <th className="hidden px-4 py-2.5 sm:table-cell">Date</th><th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => {
                  const st = stateOf(o);
                  const company = companyOf(o.company_id);
                  const name = company?.name ?? "Unknown company";
                  const date = st.key === "paid" ? `Paid ${day(o.paid_at)}` : st.key === "waiting" ? `Pay by ${day(o.offer_expires_at)}` : st.key === "expired" ? `Ended ${day(o.offer_expires_at)}` : day(o.created_at);
                  return (
                    <tr key={o.id} className="border-t border-border hover:bg-[#FCFBF9]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#F1EFEB] text-[13px] font-bold">{name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>
                          <strong className="whitespace-nowrap">{name}</strong>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{o.package_name || PAYPAL_PRODUCTS[o.product_key]?.name || o.product_key}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold">{eur(o.amount_cents)}</td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-muted-foreground md:table-cell">
                        {o.status === "paid" ? `${o.credits_used} of ${o.credit_limit} posts used` : `${o.credit_limit} posts`} · {o.duration_months} months
                      </td>
                      <td className="px-4 py-3"><span className={cn("whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-semibold", st.tone)}>{st.label}</span></td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-muted-foreground sm:table-cell">{date}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {st.key === "waiting" && (
                          <button type="button" onClick={() => copyPayLink(o)} className="mr-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-[13px] font-semibold hover:border-[#CFCBC4]">
                            <Copy className="h-3.5 w-3.5" />Copy pay link
                          </button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger aria-label="More" className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F1EFEB]"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52">
                            {company?.slug && <DropdownMenuItem asChild><a href={`/companies/${company.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Company page</a></DropdownMenuItem>}
                            <DropdownMenuItem asChild><Link to={`/admin/invoices?q=${encodeURIComponent(name)}`}><FileText className="mr-2 h-4 w-4" />Invoices</Link></DropdownMenuItem>
                            {o.status === "offered" && (<>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setWithdraw(o)} className="text-brand-red"><Ban className="mr-2 h-4 w-4" />Withdraw offer</DropdownMenuItem>
                            </>)}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-2">
        <h2 className="font-display text-[22px] font-bold">Public price list</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">What employers see on the Pricing page and at checkout. These prices are set in the PayPal price list.</p>
      </div>

      <div className="flex flex-col gap-3">
        <span className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">Single job</span>
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <PriceCard name="Free" price="€0" unit="/ month" lines="1 Standard job a month for every employer, live 30 days" />
          {LISTING_OPTIONS.map((p) => <PriceCard key={p.key} name={p.name} price={eur(p.amount_cents)} unit="/ job" lines={featuredText(p.featured_days)} tag={p.recommended ? "Most chosen" : undefined} />)}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <span className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">Monthly packages</span>
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          {MONTHLY_PACKAGES.map((p) => <PriceCard key={p.key} name={p.name} price={eur(p.amount_cents)} unit="/ month" lines={`${p.listing_credits} job posts a month, renews automatically`} dark={p.recommended} />)}
          <PriceCard name="Enterprise" price="Quote" unit="" lines="Custom volume. Employers request a quote, then you create an offer." />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <span className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">Add-on and corporate</span>
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <PriceCard name="Urgent hiring" price={eur(URGENT_ADDON.amount_cents)} unit="/ job" lines="Add-on at checkout. Urgent badge, featured all 30 days" />
          {CORPORATE_PACKAGES.map((p) => <PriceCard key={p.key} name={p.name} price={eur(p.amount_cents)} unit={`/ ${p.duration_months} months`} lines={`${p.listing_credits} posts, featured ${p.featured_days} days. Sold by offer`} tag={p.bestValue ? "Best value" : undefined} />)}
        </div>
      </div>

      <AlertDialog open={!!withdraw} onOpenChange={(v) => !v && !busy && setWithdraw(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Withdraw this offer?</AlertDialogTitle>
            <AlertDialogDescription>
              {withdraw && `${withdraw.package_name ?? "The offer"} for ${companyOf(withdraw.company_id)?.name ?? "this company"} can no longer be paid, and its pay link stops working. The record is kept under Withdrawn.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); confirmWithdraw(); }} className="bg-brand-red hover:bg-brand-dark">Withdraw offer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
