// Branded Jobs.al invoice as a real (vector, selectable text) A4 PDF.
// Built with pdf-lib so it renders the same everywhere, with no browser screenshotting.
import { degrees, PDFDocument, PDFFont, PDFPage, PDFString, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";

type Row = Record<string, unknown>;

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const RED = hex("#CF1F2A");
const INK = hex("#16181D");
const BODY = hex("#33373F");
const MUTED = hex("#6B7079");
const LINE = hex("#E6E4E0");
const PAPER = hex("#F7F6F3");
const WHITE = rgb(1, 1, 1);

const W = 595.28;
const H = 841.89;
const M = 48; // page margin

export const SELLER = {
  name: "iMake LLC",
  tagline: "Operator of Jobs.al",
  address: ["5900 Balcones Drive STE 100", "Austin, TX 78731", "USA"],
  web: "jobs.al",
};

const STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  paid: { label: "PAID", bg: "#E6F4EC", fg: "#1F6B3E" },
  partially_paid: { label: "PART PAID", bg: "#FFF3DF", fg: "#8A5300" },
  sent: { label: "DUE", bg: "#FFF3DF", fg: "#8A5300" },
  pending: { label: "DUE", bg: "#FFF3DF", fg: "#8A5300" },
  overdue: { label: "OVERDUE", bg: "#FCEDEE", fg: "#A8141F" },
  draft: { label: "DRAFT", bg: "#EEF0F3", fg: "#4A4F59" },
  void: { label: "VOID", bg: "#FCEDEE", fg: "#A8141F" },
  cancelled: { label: "CANCELLED", bg: "#FCEDEE", fg: "#A8141F" },
};

const money = (cents: unknown, currency = "EUR") => {
  const n = (Number(cents) || 0) / 100;
  const s = n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "EUR" ? `€${s}` : `${s} ${currency}`;
};
const day = (v: unknown) => {
  if (!v) return "";
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Tirane" });
};

export function reverseChargeNote(taxRate: unknown, buyerTaxId: unknown): string | null {
  const id = String(buyerTaxId ?? "").trim();
  if (Number(taxRate ?? 0) !== 0 || !id) return null;
  return `Reverse charge: VAT to be accounted for by the recipient (NUIS ${id}). / Autongarkesë: TVSH llogaritet nga marrësi.`;
}

export async function buildInvoicePdf(invoice: Row, items: Row[], settings: Record<string, string>): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const currency = String(invoice.currency || "EUR");
  const number = String(invoice.invoice_number || "");
  doc.setTitle(`Invoice ${number}`);
  doc.setAuthor(SELLER.name);
  doc.setSubject("Jobs.al invoice");
  doc.setCreator("Jobs.al");
  doc.setProducer("Jobs.al");

  // Standard PDF fonts cover Albanian letters (ë, ç) and €; anything else becomes "?".
  const clean = (font: PDFFont, s: unknown) =>
    Array.from(String(s ?? "").replace(/[\r\t]/g, " ").replace(/[\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"'))
      .map((ch) => { try { font.encodeText(ch); return ch; } catch { return "?"; } }).join("");
  const wrap = (font: PDFFont, text: unknown, size: number, maxW: number) => {
    const out: string[] = [];
    for (const para of clean(font, text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const test = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(test, size) <= maxW) { line = test; continue; }
        if (line) out.push(line);
        // break very long words
        let w = word;
        while (font.widthOfTextAtSize(w, size) > maxW) {
          let i = w.length;
          while (i > 1 && font.widthOfTextAtSize(w.slice(0, i), size) > maxW) i--;
          out.push(w.slice(0, i));
          w = w.slice(i);
        }
        line = w;
      }
      out.push(line);
    }
    return out;
  };
  const text = (p: PDFPage, s: unknown, x: number, y: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; align?: "left" | "right" | "center" } = {}) => {
    const font = o.font ?? regular, size = o.size ?? 10, str = clean(font, s);
    const w = font.widthOfTextAtSize(str, size);
    const dx = o.align === "right" ? -w : o.align === "center" ? -w / 2 : 0;
    p.drawText(str, { x: x + dx, y, size, font, color: o.color ?? BODY });
    return w;
  };
  const roundRect = (p: PDFPage, x: number, y: number, w: number, h: number, r: number, color: ReturnType<typeof rgb>, border?: ReturnType<typeof rgb>) => {
    // y is the bottom edge (PDF coordinates); drawSvgPath measures from the top-left of (x, y+h)
    const path = `M${r},0 H${w - r} Q${w},0 ${w},${r} V${h - r} Q${w},${h} ${w - r},${h} H${r} Q0,${h} 0,${h - r} V${r} Q0,0 ${r},0 Z`;
    p.drawSvgPath(path, { x, y: y + h, color, borderColor: border, borderWidth: border ? 0.75 : 0 });
  };
  const diamond = (p: PDFPage, cx: number, cy: number, r: number, color: ReturnType<typeof rgb>, opacity = 1, filled = false) => {
    const path = `M0,${-r} L${r},0 L0,${r} L${-r},0 Z`;
    p.drawSvgPath(path, filled ? { x: cx, y: cy, color, opacity } : { x: cx, y: cy, borderColor: color, borderWidth: 1, borderOpacity: opacity });
  };

  const pages: PDFPage[] = [];
  const newPage = () => {
    const p = doc.addPage([W, H]);
    pages.push(p);
    return p;
  };

  // ---------- header band ----------
  let page = newPage();
  const bandH = 104;
  page.drawRectangle({ x: 0, y: H - bandH, width: W, height: bandH, color: INK });
  // kilim motif on the right of the band
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 3; j++) {
      const cx = W - 30 - i * 34 - (j % 2) * 17, cy = H - 22 - j * 30;
      diamond(page, cx, cy, 11, RED, 0.35);
      diamond(page, cx, cy, 4, RED, 0.5, true);
    }
  }
  page.drawRectangle({ x: 0, y: H - bandH - 4, width: W, height: 4, color: RED });
  // logo: red circle with a white J, then the jobs.al wordmark
  const lx = M + 20, ly = H - bandH / 2;
  page.drawCircle({ x: lx, y: ly, size: 20, color: RED });
  text(page, "J", lx + 0.5, ly - 8.5, { font: bold, size: 24, color: WHITE, align: "center" });
  const wx = lx + 30;
  const jw = text(page, "jobs", wx, ly - 8, { font: bold, size: 24, color: WHITE });
  text(page, ".al", wx + jw, ly - 8, { font: bold, size: 24, color: RED });

  // ---------- title row ----------
  let y = H - bandH - 4 - 44;
  text(page, "Invoice", M, y, { font: bold, size: 26, color: INK });
  text(page, number, M, y - 18, { size: 11, color: MUTED });
  const st = STATUS[String(invoice.status)] ?? STATUS.sent;
  const pillW = bold.widthOfTextAtSize(st.label, 8.5) + 20;
  roundRect(page, M + bold.widthOfTextAtSize("Invoice", 26) + 12, y + 2, pillW, 18, 9, hex(st.bg));
  text(page, st.label, M + bold.widthOfTextAtSize("Invoice", 26) + 12 + pillW / 2, y + 7.5, { font: bold, size: 8.5, color: hex(st.fg), align: "center" });

  const total = Number(invoice.total) || 0;
  const paid = Number(invoice.amount_paid) || 0;
  const due = Math.max(0, total - paid);
  const isVoid = ["void", "cancelled"].includes(String(invoice.status));
  const headlineLabel = isVoid ? "Invoice total (void)" : invoice.status === "paid" ? "Amount paid" : "Amount due";
  const headlineValue = invoice.status === "paid" ? money(total, currency) : money(isVoid ? total : due, currency);
  text(page, headlineLabel, W - M, y + 6, { size: 9, color: MUTED, align: "right" });
  text(page, headlineValue, W - M, y - 18, { font: bold, size: 22, color: isVoid ? MUTED : INK, align: "right" });

  // ---------- from / bill to ----------
  y -= 58;
  const colW = (W - 2 * M - 24) / 2;
  const label = (s: string, x: number, yy: number) => text(page, s.toUpperCase(), x, yy, { font: bold, size: 7.5, color: RED });
  label("From", M, y);
  label("Bill to", M + colW + 24, y);
  // The contact email comes from Admin > Settings > Billing (company_email).
  const sellerEmail = String(settings.company_email || "").trim();
  const from = [SELLER.name, SELLER.tagline, ...SELLER.address, sellerEmail].filter(Boolean);
  const billTo = [
    invoice.billing_name || "Customer",
    invoice.tax_id ? `NUIS: ${invoice.tax_id}` : "",
    invoice.billing_address,
    [invoice.billing_postal_code, invoice.billing_city].filter(Boolean).join(" "),
    invoice.billing_country,
    invoice.billing_email,
  ].filter((v) => v && String(v).trim());
  let fy = y - 15, by = y - 15;
  from.forEach((l, i) => { text(page, l, M, fy, { font: i === 0 ? bold : regular, size: i === 0 ? 10.5 : 9.5, color: i === 0 ? INK : BODY }); fy -= 13.5; });
  billTo.forEach((l, i) => {
    for (const part of wrap(i === 0 ? bold : regular, l, i === 0 ? 10.5 : 9.5, colW)) {
      text(page, part, M + colW + 24, by, { font: i === 0 ? bold : regular, size: i === 0 ? 10.5 : 9.5, color: i === 0 ? INK : BODY });
      by -= 13.5;
    }
  });
  y = Math.min(fy, by) - 14;

  // ---------- details strip ----------
  const details: [string, string][] = [
    ["Invoice no.", number],
    ["Issue date", day(invoice.issue_date)],
    ["Due date", day(invoice.due_date)],
    ...(invoice.paid_date ? [["Paid on", day(invoice.paid_date)] as [string, string]] : []),
    ...(invoice.reference ? [["Reference", String(invoice.reference)] as [string, string]] : []),
  ].filter(([, v]) => v);
  const cellW = (W - 2 * M - 24) / details.length;
  const cellLines = details.map(([, v]) => wrap(bold, v, 9.5, cellW - 8).slice(0, 3));
  const stripH = 34 + Math.max(...cellLines.map((l) => l.length)) * 12;
  roundRect(page, M, y - stripH, W - 2 * M, stripH, 10, PAPER);
  details.forEach(([k], i) => {
    const x = M + 12 + i * cellW;
    text(page, k, x, y - 17, { size: 8, color: MUTED });
    cellLines[i].forEach((l, j) => text(page, l, x, y - 32 - j * 12, { font: bold, size: 9.5, color: INK }));
  });
  y -= stripH + 26;

  // ---------- items table ----------
  const cols = { desc: M + 12, qty: W - M - 190, unit: W - M - 100, amt: W - M - 12 };
  const descW = cols.qty - cols.desc - 30;
  const drawHead = () => {
    roundRect(page, M, y - 24, W - 2 * M, 24, 7, INK);
    text(page, "Description", cols.desc, y - 15.5, { font: bold, size: 8.5, color: WHITE });
    text(page, "Qty", cols.qty, y - 15.5, { font: bold, size: 8.5, color: WHITE, align: "center" });
    text(page, "Unit price", cols.unit, y - 15.5, { font: bold, size: 8.5, color: WHITE, align: "right" });
    text(page, "Amount", cols.amt, y - 15.5, { font: bold, size: 8.5, color: WHITE, align: "right" });
    y -= 24;
  };
  drawHead();
  const rows = items.length ? items : [{ description: "Jobs.al services", quantity: 1, unit_price: total, total }];
  for (const it of rows) {
    const lines = wrap(regular, it.description, 9.5, descW);
    const rowH = Math.max(30, 14 + lines.length * 12.5);
    if (y - rowH < 200) { // leave room for totals and footer
      page = newPage();
      y = H - M - 10;
      drawHead();
    }
    lines.forEach((l, i) => text(page, l, cols.desc, y - 18 - i * 12.5, { size: 9.5, color: INK }));
    text(page, String(it.quantity ?? 1), cols.qty, y - 18, { size: 9.5, align: "center" });
    text(page, money(it.unit_price, currency), cols.unit, y - 18, { size: 9.5, align: "right" });
    text(page, money(it.total, currency), cols.amt, y - 18, { font: bold, size: 9.5, color: INK, align: "right" });
    y -= rowH;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.75, color: LINE });
  }

  // ---------- totals ----------
  y -= 18;
  const tx = W - M - 220;
  const totalsRow = (k: string, v: string, o: { strong?: boolean; color?: ReturnType<typeof rgb> } = {}) => {
    text(page, k, tx, y, { font: o.strong ? bold : regular, size: o.strong ? 11 : 9.5, color: o.color ?? (o.strong ? INK : BODY) });
    text(page, v, W - M - 12, y, { font: o.strong ? bold : regular, size: o.strong ? 11 : 9.5, color: o.color ?? INK, align: "right" });
    y -= o.strong ? 22 : 17;
  };
  totalsRow("Subtotal", money(invoice.subtotal, currency));
  if (Number(invoice.discount_amount) > 0) totalsRow("Discount", `-${money(invoice.discount_amount, currency)}`, { color: hex("#1F6B3E") });
  totalsRow(Number(invoice.tax_rate) ? `VAT (${invoice.tax_rate}%)` : "VAT", money(invoice.tax_amount, currency));
  page.drawLine({ start: { x: tx, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 1, color: INK });
  y -= 6;
  totalsRow("Total", money(total, currency), { strong: true });
  if (paid > 0) {
    totalsRow("Paid", `-${money(paid, currency)}`, { color: hex("#1F6B3E") });
    totalsRow("Balance due", money(due, currency), { strong: true });
  }

  // ---------- payment, notes, legal ----------
  let ly2 = y - 6;
  const block = (title: string, body: string[], link?: string) => {
    const lines = body.flatMap((b) => wrap(regular, b, 9, W - 2 * M - 28));
    const h = 26 + lines.length * 12.5;
    if (ly2 - h < 90) { page = newPage(); ly2 = H - M - 10; }
    roundRect(page, M, ly2 - h, W - 2 * M, h, 10, PAPER);
    text(page, title, M + 14, ly2 - 17, { font: bold, size: 9.5, color: INK });
    lines.forEach((l, i) => text(page, l, M + 14, ly2 - 32 - i * 12.5, { size: 9, color: link && body.includes(l) ? RED : BODY }));
    if (link) {
      // make the payment link clickable
      const annot = doc.context.obj({
        Type: "Annot", Subtype: "Link", Border: [0, 0, 0],
        Rect: [M, ly2 - h, W - M, ly2],
        A: { Type: "Action", S: "URI", URI: PDFString.of(link) },
      });
      page.node.addAnnot(doc.context.register(annot));
    }
    ly2 -= h + 12;
  };
  const open = !["paid", "void", "cancelled"].includes(String(invoice.status));
  if (open && invoice.payment_link) block("Pay online (PayPal or card)", [String(invoice.payment_link)], String(invoice.payment_link));
  if (open && settings.bank_name) {
    block("Bank transfer", [
      `Bank: ${settings.bank_name}`,
      ...(settings.bank_account ? [`Account: ${settings.bank_account}`] : []),
      ...(settings.bank_iban ? [`IBAN: ${settings.bank_iban}`] : []),
      ...(settings.bank_swift ? [`SWIFT: ${settings.bank_swift}`] : []),
      `Please use ${number} as the payment reference.`,
    ]);
  }
  const rc = reverseChargeNote(invoice.tax_rate, invoice.tax_id);
  const notes = [String(invoice.notes ?? "").trim(), String(invoice.terms ?? "").trim()].filter(Boolean);
  if (notes.length || rc) block("Notes", [...notes, ...(rc ? [rc] : [])]);

  // ---------- watermark, footer, page numbers ----------
  pages.forEach((p, i) => {
    if (isVoid) {
      const wm = STATUS[String(invoice.status)].label;
      const size = 120, w = bold.widthOfTextAtSize(wm, size);
      p.drawText(wm, { x: W / 2 - (w / 2) * Math.cos(Math.PI / 6) + 30, y: H / 2 - (w / 2) * Math.sin(Math.PI / 6), size, font: bold, color: RED, opacity: 0.08, rotate: degrees(30) });
    }
    for (let k = 0; k < 15; k++) diamond(p, M + 6 + k * 14, 58, 3.2, RED, 0.6, k % 3 === 1);
    p.drawLine({ start: { x: M, y: 48 }, end: { x: W - M, y: 48 }, thickness: 0.75, color: LINE });
    text(p, settings.invoice_footer_text || "Thank you for your business.", M, 32, { size: 8.5, color: MUTED });
    text(p, [SELLER.web, sellerEmail, `Page ${i + 1} of ${pages.length}`].filter(Boolean).join("  ·  "), W - M, 32, { size: 8.5, color: MUTED, align: "right" });
  });

  return await doc.save();
}

/** Base64 for JSON transport. */
export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
