import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from "@/lib/router";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AdminPage, PageHeader, StatGrid, StatCard, Card, Tabs, FilterBar, Tag, Empty, th, td, tableCls, theadCls, trCls, inputCls, btn, btnPrimary, btnSm, type Tone } from "@/components/admin/ui";
import { cn } from "@/lib/utils";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { format } from "date-fns";
import { INVOICE_SELLER, reverseChargeNote } from "@/lib/invoiceRules";
import { downloadInvoicePdf } from "@/lib/invoiceDownload";
import { 
  FileText, Search, Download, Plus, Eye, Send, 
  RefreshCcw, Ban, DollarSign, Calendar, Building,
  FileSpreadsheet, MoreHorizontal, Mail, X, Settings2
} from "lucide-react";

type InvView = "all" | "unpaid" | "paid" | "void" | "draft";
const eurC = (c: number) => `€${((c || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const STATUS_LABEL: Record<string, string> = { draft: "Draft", pending: "Unpaid", sent: "Sent", paid: "Paid", partially_paid: "Part paid", overdue: "Overdue", cancelled: "Cancelled", refunded: "Refunded", void: "Void" };
const STATUS_TONE: Record<string, Tone> = { draft: "gray", pending: "amber", sent: "blue", paid: "green", partially_paid: "amber", overdue: "red", cancelled: "gray", refunded: "gray", void: "gray" };
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Invoice = {
  id: string;
  invoice_number: string;
  company_id: string | null;
  user_id: string | null;
  status: string;
  issue_date: string;
  due_date: string | null;
  paid_date: string | null;
  subtotal: number;
  tax_rate: number;
  billing_address: string | null;
  tax_amount: number;
  discount_amount: number;
  total: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  billing_name: string | null;
  billing_email: string | null;
  billing_city: string | null;
  billing_country: string | null;
  tax_id: string | null;
  reference: string | null;
  payment_link: string | null;
  source_type: string | null;
  created_at: string;
  companies?: { name: string; slug: string } | null;
};

type InvoiceItem = {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
};

const statusColors: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  pending: "bg-yellow-500/20 text-yellow-600",
  sent: "bg-blue-500/20 text-blue-600",
  paid: "bg-green-500/20 text-green-600",
  partially_paid: "bg-orange-500/20 text-orange-600",
  overdue: "bg-red-500/20 text-red-600",
  cancelled: "bg-muted text-muted-foreground",
  refunded: "bg-purple-500/20 text-purple-600",
  void: "bg-muted text-muted-foreground line-through",
};


const safeFormat = (value: string | Date | null | undefined, fmt: string) => {
  if (!value) return "-";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "-" : format(d, fmt);
};


export default function AdminInvoices() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(() => params.get("q") || "");
  const [view, setView] = useState<InvView>("all");
  useEffect(() => { const q = params.get("q"); if (q !== null) { setSearchQuery(q); setView("all"); } }, [params]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);

  // Form state for new invoice
  const [newInvoice, setNewInvoice] = useState({
    billing_name: "",
    billing_email: "",
    billing_address: "",
    tax_id: "",
    reference: "",
    notes: "",
    items: [{ description: "", quantity: 1, unit_price: 0 }],
  });

  const { data: invoices, isLoading } = useQuery({
    queryKey: ["admin-invoices", statusFilter],
    queryFn: async () => {
      let query = supabase
        .from("invoices")
        .select(`*, companies!invoices_company_id_fkey(name, slug)`)
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Invoice[];
    },
  });

  const { data: invoiceItems } = useQuery({
    queryKey: ["invoice-items", selectedInvoice?.id],
    queryFn: async () => {
      if (!selectedInvoice) return [];
      const { data, error } = await supabase
        .from("invoice_items")
        .select("*")
        .eq("invoice_id", selectedInvoice.id)
        .order("sort_order");
      if (error) throw error;
      return data as InvoiceItem[];
    },
    enabled: !!selectedInvoice,
  });

  const { data: stats } = useQuery({
    queryKey: ["invoice-stats"],
    queryFn: async () => {
      let { data, error } = await supabase.from("invoices").select("status, total, amount_paid");
      if (error) throw error;

      data = data ?? [];
      const total = data.length;
      const paid = data.filter(i => i.status === "paid").length;
      const pending = data.filter(i => ["pending", "sent"].includes(i.status)).length;
      const overdue = data.filter(i => i.status === "overdue").length;
      const totalRevenue = data.filter(i => i.status === "paid").reduce((sum, i) => sum + i.total, 0);
      const outstanding = data.filter(i => ["pending", "sent", "overdue", "partially_paid"].includes(i.status))
        .reduce((sum, i) => sum + (i.total - i.amount_paid), 0);

      return { total, paid, pending, overdue, totalRevenue, outstanding };
    },
  });

  const createInvoiceMutation = useMutation({
    mutationFn: async () => {
      const subtotal = newInvoice.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
      const taxRate = 20;
      const taxAmount = Math.round(subtotal * taxRate / 100);
      const total = subtotal + taxAmount;

      const { data: invoice, error: invoiceError } = await supabase
        .from("invoices")
        .insert([{
          invoice_number: "", // Auto-generated by trigger
          billing_name: newInvoice.billing_name,
          billing_email: newInvoice.billing_email,
          billing_address: newInvoice.billing_address,
          tax_id: newInvoice.tax_id || null,
          reference: newInvoice.reference || null,
          notes: newInvoice.notes,
          subtotal,
          tax_rate: taxRate,
          tax_amount: taxAmount,
          total,
          status: "draft",
          source_type: "manual",
          due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        }])
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Insert items
      const items = newInvoice.items.map((item, index) => ({
        invoice_id: invoice.id,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        tax_rate: taxRate,
        tax_amount: Math.round(item.quantity * item.unit_price * taxRate / 100),
        total: item.quantity * item.unit_price + Math.round(item.quantity * item.unit_price * taxRate / 100),
        sort_order: index,
      }));

      const { error: itemsError } = await supabase.from("invoice_items").insert(items);
      if (itemsError) throw itemsError;

      return invoice;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["invoice-stats"] });
      toast.success("Invoice created successfully");
      setIsCreateOpen(false);
      setNewInvoice({ billing_name: "", billing_email: "", billing_address: "", tax_id: "", reference: "", notes: "", items: [{ description: "", quantity: 1, unit_price: 0 }] });
    },
    onError: (error) => toast.error("Failed to create invoice: " + error.message),
  });

  const [details, setDetails] = useState({ due_date: "", tax_id: "", billing_address: "", billing_city: "", billing_country: "", reference: "" });
  const openInvoice = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setDetails({
      due_date: inv.due_date ? inv.due_date.slice(0, 10) : "",
      tax_id: inv.tax_id ?? "",
      billing_address: inv.billing_address ?? "",
      billing_city: inv.billing_city ?? "",
      billing_country: inv.billing_country ?? "",
      reference: inv.reference ?? "",
    });
    setIsViewOpen(true);
  };
  const saveDetailsMutation = useMutation({
    mutationFn: async () => {
      if (!selectedInvoice) return;
      const updates = {
        due_date: details.due_date ? new Date(details.due_date + "T12:00:00Z").toISOString() : null,
        tax_id: details.tax_id.trim() || null,
        billing_address: details.billing_address.trim() || null,
        billing_city: details.billing_city.trim() || null,
        billing_country: details.billing_country.trim() || null,
        reference: details.reference.trim() || null,
      };
      const { error } = await supabase.from("invoices").update(updates).eq("id", selectedInvoice.id);
      if (error) throw error;
      setSelectedInvoice({ ...selectedInvoice, ...updates });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-invoices"] });
      toast.success("Invoice details saved");
    },
    onError: (error) => toast.error("Failed to save: " + error.message),
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status, paid_date }: { id: string; status: string; paid_date?: string }) => {
      const updates: { status: string; paid_date?: string; amount_paid?: number } = { status };
      if (paid_date) updates.paid_date = paid_date;
      if (status === "paid") updates.amount_paid = selectedInvoice?.total;

      const { error } = await supabase.from("invoices").update(updates).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-invoices"] });
      queryClient.invalidateQueries({ queryKey: ["invoice-stats"] });
      toast.success("Invoice status updated");
    },
    onError: (error) => toast.error("Failed to update: " + error.message),
  });

  const sendInvoiceMutation = useMutation({
    mutationFn: async (invoice: Invoice) => {
      const { error } = await supabase.functions.invoke("send-email", {
        body: {
          to: invoice.billing_email,
          templateSlug: "invoice-created",
          data: {
            invoiceNumber: invoice.invoice_number,
            amount: (invoice.total / 100).toFixed(2),
            currency: invoice.currency,
            dueDate: invoice.due_date ? safeFormat((invoice.due_date), "PPP") : "N/A",
          },
        },
      });
      if (error) throw error;

      await supabase.from("invoices").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", invoice.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-invoices"] });
      toast.success("Invoice sent successfully");
    },
    onError: (error) => toast.error("Failed to send: " + error.message),
  });

  const exportToCSV = () => {
    if (!invoices?.length) return;

    const headers = ["Invoice #", "Customer", "Email", "Status", "Issue Date", "Due Date", "Subtotal", "Tax", "Total", "Paid", "Outstanding"];
    const rows = invoices.map(inv => [
      inv.invoice_number,
      inv.billing_name || inv.companies?.name || "",
      inv.billing_email || "",
      inv.status,
      safeFormat((inv.issue_date), "yyyy-MM-dd"),
      inv.due_date ? safeFormat((inv.due_date), "yyyy-MM-dd") : "",
      (inv.subtotal / 100).toFixed(2),
      (inv.tax_amount / 100).toFixed(2),
      (inv.total / 100).toFixed(2),
      (inv.amount_paid / 100).toFixed(2),
      (inv.amount_due / 100).toFixed(2),
    ]);

    const csvCell = (v: unknown) => {
      let t = String(v ?? "");
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return `"${t.replace(/"/g, '""')}"`;
    };
    const csvContent = [headers.map(csvCell).join(","), ...rows.map(r => r.map(csvCell).join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoices-${safeFormat(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported to CSV");
  };

  const filteredInvoices = invoices?.filter(inv => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      inv.invoice_number.toLowerCase().includes(q) ||
      inv.billing_name?.toLowerCase().includes(q) ||
      inv.billing_email?.toLowerCase().includes(q) ||
      inv.companies?.name?.toLowerCase().includes(q)
    );
  });

  const UNPAID = ["pending", "sent", "overdue", "partially_paid"];
  const unpaidList = (invoices || []).filter((i) => UNPAID.includes(i.status));
  const overdueList = unpaidList.filter((i) => i.status === "overdue" || (i.due_date && Date.parse(i.due_date) < Date.now()));
  const voidList = (invoices || []).filter((i) => ["void", "cancelled"].includes(i.status));
  const paidYear = (invoices || []).filter((i) => i.status === "paid" && new Date(i.paid_date || i.issue_date).getFullYear() === new Date().getFullYear());
  const unpaidCents = unpaidList.reduce((s, i) => s + (i.amount_due || 0), 0);
  const overdueCents = overdueList.reduce((s, i) => s + (i.amount_due || 0), 0);
  const paidYearCents = paidYear.reduce((s, i) => s + (i.total || 0), 0);
  const shownInvoices = (filteredInvoices || []).filter((i) =>
    view === "all" ? true : view === "unpaid" ? UNPAID.includes(i.status) : view === "void" ? ["void", "cancelled"].includes(i.status) : i.status === view);

  const addItem = () => {
    setNewInvoice(prev => ({
      ...prev,
      items: [...prev.items, { description: "", quantity: 1, unit_price: 0 }],
    }));
  };

  const updateItem = (index: number, field: string, value: string | number) => {
    setNewInvoice(prev => ({
      ...prev,
      items: prev.items.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));
  };

  const removeItem = (index: number) => {
    if (newInvoice.items.length === 1) return;
    setNewInvoice(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  return (
    <AdminPage>
      <PageHeader title="Invoices" sub="Every invoice jobs.al has issued. Invoices are never deleted; voiding keeps the number." actions={<>
          <button type="button" className={btn} onClick={exportToCSV}><Download className="h-4 w-4" />Export CSV</button>
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <button type="button" className={btnPrimary}><Plus className="h-4 w-4" />New invoice</button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create New Invoice</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Customer Name</Label>
                    <Input
                      value={newInvoice.billing_name}
                      onChange={(e) => setNewInvoice(prev => ({ ...prev, billing_name: e.target.value }))}
                      placeholder="Company or person name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={newInvoice.billing_email}
                      onChange={(e) => setNewInvoice(prev => ({ ...prev, billing_email: e.target.value }))}
                      placeholder="billing@example.com"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Tax ID (NUIS)</Label>
                    <Input value={newInvoice.tax_id} onChange={(e) => setNewInvoice(prev => ({ ...prev, tax_id: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>Reference</Label>
                    <Input value={newInvoice.reference} onChange={(e) => setNewInvoice(prev => ({ ...prev, reference: e.target.value }))} placeholder="e.g. Contract number" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Billing Address</Label>
                  <Textarea
                    value={newInvoice.billing_address}
                    onChange={(e) => setNewInvoice(prev => ({ ...prev, billing_address: e.target.value }))}
                    placeholder="Full billing address"
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label>Line Items</Label>
                    <Button variant="outline" size="sm" onClick={addItem}>
                      <Plus className="h-4 w-4 mr-1" />
                      Add Item
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {newInvoice.items.map((item, index) => (
                      <div key={index} className="flex gap-2 items-start">
                        <Input
                          placeholder="Description"
                          value={item.description}
                          onChange={(e) => updateItem(index, "description", e.target.value)}
                          className="flex-1"
                        />
                        <Input
                          type="number"
                          placeholder="Qty"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, "quantity", parseInt(e.target.value) || 1)}
                          className="w-20"
                        />
                        <Input
                          type="number"
                          placeholder="Price (€)"
                          value={item.unit_price / 100 || ""}
                          onChange={(e) => updateItem(index, "unit_price", Math.round(parseFloat(e.target.value) * 100) || 0)}
                          className="w-28"
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeItem(index)}
                          disabled={newInvoice.items.length === 1}
                        >
                          <Ban className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <div className="text-right text-sm text-muted-foreground">
                    Subtotal: €{(newInvoice.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0) / 100).toFixed(2)}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={newInvoice.notes}
                    onChange={(e) => setNewInvoice(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Additional notes"
                    rows={2}
                  />
                </div>
                <Button onClick={() => createInvoiceMutation.mutate()} disabled={createInvoiceMutation.isPending} className="w-full">
                  {createInvoiceMutation.isPending ? "Creating..." : "Create Invoice"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
      </>} />

      <StatGrid>
        <StatCard label="Unpaid" value={eurC(unpaidCents)} hint={unpaidList.length ? `${unpaidList.length} invoice${unpaidList.length === 1 ? "" : "s"} waiting` : "no invoices waiting"} active={view === "unpaid"} onClick={() => setView("unpaid")} />
        <StatCard label="Overdue" value={eurC(overdueCents)} hint={overdueList.length ? `${overdueList.length} past the due date` : "nothing late"} onClick={() => setView("unpaid")} />
        <StatCard label="Paid this year" value={eurC(paidYearCents)} hint={`${paidYear.length} invoice${paidYear.length === 1 ? "" : "s"}`} active={view === "paid"} onClick={() => setView("paid")} />
        <StatCard label="Void or cancelled" value={voidList.length} hint="numbers kept" active={view === "void"} onClick={() => setView("void")} />
      </StatGrid>

      <Card>
        <Tabs<InvView> value={view} onChange={setView} tabs={[
          { key: "all", label: "All", count: (invoices || []).length }, { key: "unpaid", label: "Unpaid", count: unpaidList.length },
          { key: "paid", label: "Paid", count: (invoices || []).filter((i) => i.status === "paid").length },
          { key: "void", label: "Void or cancelled", count: voidList.length }, { key: "draft", label: "Drafts", count: (invoices || []).filter((i) => i.status === "draft").length },
        ]} />
        <FilterBar>
          <label className={cn(inputCls, "flex flex-[1_1_260px] items-center gap-2")}>
            <Search className="h-4 w-4 text-muted-foreground" />
            <input value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); if (params.get("q")) setParams({}, { replace: true }); }} placeholder="Search invoice number, customer or email" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
            {searchQuery && <button type="button" aria-label="Clear" onClick={() => { setSearchQuery(""); setParams({}, { replace: true }); }}><X className="h-4 w-4 text-muted-foreground" /></button>}
          </label>
          <Link to="/admin/settings?section=billing" className={btnSm}><Settings2 className="h-3.5 w-3.5" />Billing details</Link>
        </FilterBar>
        {isLoading ? <p className="p-6 text-sm text-muted-foreground">Loading invoices…</p> : shownInvoices.length === 0 ? <Empty title="No invoices here">Try another tab or search.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className={theadCls}><tr>
                <th className={th}>Invoice</th><th className={th}>Customer</th><th className={cn(th, "hidden sm:table-cell")}>Issued</th><th className={cn(th, "hidden md:table-cell")}>Due</th>
                <th className={th}>Total</th><th className={cn(th, "hidden md:table-cell")}>Still owed</th><th className={th}>Status</th><th className={th} />
              </tr></thead>
              <tbody>
                {shownInvoices.map((invoice) => (
                  <tr key={invoice.id} className={cn(trCls, "cursor-pointer")} onClick={(e) => { if ((e.target as HTMLElement).closest("button,a,[role=menu]")) return; openInvoice(invoice); }}>
                    <td className={cn(td, "whitespace-nowrap font-semibold")}>{invoice.invoice_number}</td>
                    <td className={td}><strong className="block max-w-[220px] truncate">{invoice.billing_name || invoice.companies?.name || "No name"}</strong><span className="block max-w-[220px] truncate text-[13px] text-muted-foreground">{invoice.billing_email}</span></td>
                    <td className={cn(td, "hidden whitespace-nowrap text-muted-foreground sm:table-cell")}>{safeFormat(invoice.issue_date, "d MMM yyyy")}</td>
                    <td className={cn(td, "hidden whitespace-nowrap text-muted-foreground md:table-cell")}>{invoice.due_date ? safeFormat(invoice.due_date, "d MMM yyyy") : "·"}</td>
                    <td className={cn(td, "whitespace-nowrap font-semibold")}>{eurC(invoice.total)}</td>
                    <td className={cn(td, "hidden whitespace-nowrap md:table-cell")}>{invoice.amount_due > 0 && !["void", "cancelled"].includes(invoice.status) ? <span className="font-semibold text-[#8A5300]">{eurC(invoice.amount_due)}</span> : eurC(0)}</td>
                    <td className={td}><Tag tone={STATUS_TONE[invoice.status] || "gray"}>{STATUS_LABEL[invoice.status] || invoice.status}</Tag></td>
                    <td className={cn(td, "text-right")}>
                      <DropdownMenu>
                        <DropdownMenuTrigger aria-label="More" className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F1EFEB]"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem onClick={() => openInvoice(invoice)}><Eye className="mr-2 h-4 w-4" />Open</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => downloadInvoicePdf(invoice.id)}><Download className="mr-2 h-4 w-4" />Download PDF</DropdownMenuItem>
                          {invoice.billing_email && invoice.status === "draft" && <DropdownMenuItem onClick={() => sendInvoiceMutation.mutate(invoice)}><Send className="mr-2 h-4 w-4" />Send to client</DropdownMenuItem>}
                          {invoice.billing_email && ["sent", "overdue"].includes(invoice.status) && <DropdownMenuItem onClick={() => sendInvoiceMutation.mutate(invoice)}><Mail className="mr-2 h-4 w-4" />Send a reminder</DropdownMenuItem>}
                          {["pending", "sent", "overdue", "partially_paid"].includes(invoice.status) && <DropdownMenuItem onClick={() => { setSelectedInvoice(invoice); updateStatusMutation.mutate({ id: invoice.id, status: "paid", paid_date: new Date().toISOString() }); }}><DollarSign className="mr-2 h-4 w-4" />Mark as paid</DropdownMenuItem>}
                          {invoice.status !== "void" && invoice.status !== "paid" && <DropdownMenuItem onClick={() => updateStatusMutation.mutate({ id: invoice.id, status: "void" })} className="text-brand-red"><Ban className="mr-2 h-4 w-4" />Void</DropdownMenuItem>}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* View Invoice Dialog */}
      <Sheet open={isViewOpen} onOpenChange={setIsViewOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-[620px]">
          <SheetHeader className="text-left">
            <span className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">Invoice</span>
            <SheetTitle className="font-display text-2xl font-bold">{selectedInvoice?.invoice_number}</SheetTitle>
            {selectedInvoice && <div><Tag tone={STATUS_TONE[selectedInvoice.status] || "gray"}>{STATUS_LABEL[selectedInvoice.status] || selectedInvoice.status}</Tag></div>}
          </SheetHeader>
          {selectedInvoice && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" className={btnSm} onClick={() => downloadInvoicePdf(selectedInvoice.id)}><Download className="h-3.5 w-3.5" />Download PDF</button>
              {selectedInvoice.billing_email && ["draft", "sent", "overdue", "pending"].includes(selectedInvoice.status)
                ? <button type="button" className={btnSm} onClick={() => sendInvoiceMutation.mutate(selectedInvoice)}><Send className="h-3.5 w-3.5" />{selectedInvoice.status === "draft" ? "Send to client" : "Send a reminder"}</button>
                : <span />}
              {["pending", "sent", "overdue", "partially_paid"].includes(selectedInvoice.status) && <button type="button" className={btnSm} onClick={() => updateStatusMutation.mutate({ id: selectedInvoice.id, status: "paid", paid_date: new Date().toISOString() })}><DollarSign className="h-3.5 w-3.5" />Mark as paid</button>}
              {!["void", "paid"].includes(selectedInvoice.status) && <button type="button" className={cn(btnSm, "text-[#A8141F]")} onClick={() => updateStatusMutation.mutate({ id: selectedInvoice.id, status: "void" })}><Ban className="h-3.5 w-3.5" />Void</button>}
            </div>
          )}
          {selectedInvoice && (
            <div className="mt-5 space-y-4 rounded-xl border border-border p-5 shadow-[0_10px_30px_-18px_rgba(22,24,29,.3)]">
              <div className="flex flex-wrap justify-between gap-4">
                <div className="text-sm">
                  <p className="text-xs uppercase text-muted-foreground mb-1">From</p>
                  <p className="font-medium">{INVOICE_SELLER.name}</p>
                  <p className="text-muted-foreground">{INVOICE_SELLER.tagline}</p>
                  {INVOICE_SELLER.address.map((l) => <p key={l} className="text-muted-foreground">{l}</p>)}
                  <p className="text-muted-foreground">{INVOICE_SELLER.email}</p>
                </div>
                <div className="text-sm">
                  <p className="text-xs uppercase text-muted-foreground mb-1">Bill to</p>
                  <p className="font-medium">{selectedInvoice.billing_name}</p>
                  {selectedInvoice.tax_id && <p className="text-muted-foreground">NUIS: {selectedInvoice.tax_id}</p>}
                  {selectedInvoice.billing_address && <p className="text-muted-foreground">{selectedInvoice.billing_address}</p>}
                  {(selectedInvoice.billing_city || selectedInvoice.billing_country) && (
                    <p className="text-muted-foreground">{[selectedInvoice.billing_city, selectedInvoice.billing_country].filter(Boolean).join(", ")}</p>
                  )}
                  <p className="text-muted-foreground">{selectedInvoice.billing_email}</p>
                </div>
                <div className="text-right">
                  <Badge className={statusColors[selectedInvoice.status]}>
                    {selectedInvoice.status.replace("_", " ")}
                  </Badge>
                  {selectedInvoice.reference && (
                    <p className="text-sm text-muted-foreground mt-2">Reference: {selectedInvoice.reference}</p>
                  )}
                  <p className="text-sm text-muted-foreground mt-2">
                    Issued: {safeFormat((selectedInvoice.issue_date), "PPP")}
                  </p>
                  {selectedInvoice.due_date && (
                    <p className="text-sm text-muted-foreground">
                      Due: {safeFormat((selectedInvoice.due_date), "PPP")}
                    </p>
                  )}
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoiceItems?.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.description}</TableCell>
                      <TableCell className="text-right">{item.quantity}</TableCell>
                      <TableCell className="text-right">€{(item.unit_price / 100).toFixed(2)}</TableCell>
                      <TableCell className="text-right">€{(item.total / 100).toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="border-t pt-4 space-y-1 text-right">
                <p>Subtotal: €{(selectedInvoice.subtotal / 100).toFixed(2)}</p>
                <p>Tax ({selectedInvoice.tax_rate}%): €{(selectedInvoice.tax_amount / 100).toFixed(2)}</p>
                {selectedInvoice.discount_amount > 0 && (
                  <p className="text-green-600">Discount: -€{(selectedInvoice.discount_amount / 100).toFixed(2)}</p>
                )}
                <p className="text-lg font-bold">Total: €{(selectedInvoice.total / 100).toFixed(2)}</p>
                {selectedInvoice.amount_paid > 0 && (
                  <>
                    <p className="text-green-600">Paid: €{(selectedInvoice.amount_paid / 100).toFixed(2)}</p>
                    <p className="font-medium">Balance Due: €{(selectedInvoice.amount_due / 100).toFixed(2)}</p>
                  </>
                )}
              </div>

              {reverseChargeNote(selectedInvoice.tax_rate, selectedInvoice.tax_id) && (
                <p className="text-sm">{reverseChargeNote(selectedInvoice.tax_rate, selectedInvoice.tax_id)}</p>
              )}
              {selectedInvoice.payment_link && !["paid", "void", "cancelled"].includes(selectedInvoice.status) && (
                <p className="text-sm break-all">
                  Pay online: <a className="text-primary underline" href={selectedInvoice.payment_link} target="_blank" rel="noreferrer">{selectedInvoice.payment_link}</a>
                </p>
              )}

              <div className="border-t pt-4 space-y-3">
                <p className="font-medium text-sm">Edit details</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1"><Label>Due date</Label><Input type="date" value={details.due_date} onChange={(e) => setDetails(d => ({ ...d, due_date: e.target.value }))} /></div>
                  <div className="space-y-1"><Label>Reference</Label><Input value={details.reference} onChange={(e) => setDetails(d => ({ ...d, reference: e.target.value }))} /></div>
                  <div className="space-y-1"><Label>Tax ID (NUIS)</Label><Input value={details.tax_id} onChange={(e) => setDetails(d => ({ ...d, tax_id: e.target.value }))} /></div>
                  <div className="space-y-1"><Label>Address</Label><Input value={details.billing_address} onChange={(e) => setDetails(d => ({ ...d, billing_address: e.target.value }))} /></div>
                  <div className="space-y-1"><Label>City</Label><Input value={details.billing_city} onChange={(e) => setDetails(d => ({ ...d, billing_city: e.target.value }))} /></div>
                  <div className="space-y-1"><Label>Country</Label><Input value={details.billing_country} onChange={(e) => setDetails(d => ({ ...d, billing_country: e.target.value }))} /></div>
                </div>
                <div className="flex justify-end">
                  <Button size="sm" onClick={() => saveDetailsMutation.mutate()} disabled={saveDetailsMutation.isPending}>Save details</Button>
                </div>
              </div>

            </div>
          )}
        </SheetContent>
      </Sheet>
    </AdminPage>
  );
}