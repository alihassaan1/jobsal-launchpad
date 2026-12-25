import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/** Downloads the branded invoice PDF, built on the server (generate-invoice-pdf). */
export async function downloadInvoicePdf(invoiceId: string, invoiceNumber?: string) {
  const t = toast.loading("Preparing invoice PDF…");
  try {
    const { data, error } = await supabase.functions.invoke("generate-invoice-pdf", { body: { invoiceId } });
    if (error || !data?.pdf) throw error || new Error(data?.error || "No invoice content");
    const bin = atob(data.pdf);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.invoiceNumber || invoiceNumber || "invoice"}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast.success("Invoice downloaded", { id: t });
  } catch (e) {
    console.error(e);
    toast.error("Could not generate the invoice PDF", { id: t });
  }
}
