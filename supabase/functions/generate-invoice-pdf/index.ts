import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.74.0";
import { buildInvoicePdf, toBase64 } from "./invoicePdf.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface InvoiceData {
  invoiceId: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { invoiceId }: InvoiceData = await req.json();
    if (typeof invoiceId !== "string" || !/^[0-9a-f-]{36}$/i.test(invoiceId)) {
      return new Response(JSON.stringify({ error: "Invalid invoice" }), { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } });
    }
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await supabase.auth.getUser(token);
    const deny = () => new Response(JSON.stringify({ error: "Not allowed" }), { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } });
    if (!user) return deny();
    const { data: inv } = await supabase.from("invoices").select("user_id, company_id").eq("id", invoiceId).maybeSingle();
    if (!inv) return deny();
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
    let allowed = !!isAdmin || inv.user_id === user.id;
    if (!allowed && inv.company_id) {
      const { data: member } = await supabase.rpc("is_company_member", { _company_id: inv.company_id, _user_id: user.id, _min_role: "viewer" });
      allowed = !!member;
    }
    if (!allowed) return deny();

    // Fetch invoice with items
    const { data: invoice, error: invoiceError } = await supabase
      .from("invoices")
      .select("*")
      .eq("id", invoiceId)
      .single();

    if (invoiceError) throw invoiceError;

    const { data: items, error: itemsError } = await supabase
      .from("invoice_items")
      .select("*")
      .eq("invoice_id", invoiceId)
      .order("sort_order");

    if (itemsError) throw itemsError;

    // Fetch billing settings
    const { data: settings } = await supabase
      .from("billing_settings")
      .select("key, value");

    const settingsMap: Record<string, string> = {};
    settings?.forEach((s: { key: string; value: string }) => {
      settingsMap[s.key] = s.value;
    });

    // Build the branded PDF on the server so every download looks the same.
    const pdf = await buildInvoicePdf(invoice, items ?? [], settingsMap);

    return new Response(
      JSON.stringify({ success: true, pdf: toBase64(pdf), invoiceNumber: invoice.invoice_number }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  } catch (error: unknown) {
    console.error("Error generating invoice PDF:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
});
