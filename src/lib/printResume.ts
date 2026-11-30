/**
 * Prints a rendered CV through a hidden iframe so the browser's own PDF engine
 * produces it ("Save as PDF"). Unlike the old canvas screenshot this gives real,
 * selectable text that applicant tracking systems can read, sharp at any zoom,
 * small files, and page breaks that fall between sections rather than through lines.
 */
export async function printResume(source: HTMLElement, title: string): Promise<void> {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  Object.assign(iframe.style, {
    position: "fixed",
    right: "0",
    bottom: "0",
    width: "0",
    height: "0",
    border: "0",
    visibility: "hidden",
  });
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc) {
    iframe.remove();
    throw new Error("Could not open the print view");
  }

  // Copy the page's styles and fonts so the CV looks exactly like the preview.
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((node) => node.outerHTML)
    .join("\n");
  const safeTitle = title.replace(/[<>&"]/g, "");

  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><base href="${location.origin}/"><title>${safeTitle}</title>${styles}
<style>
  @page { size: A4; margin: 12mm 0; }
  @page :first { margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: #ffffff !important; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .cv-page { width: 210mm !important; max-width: 210mm !important; min-height: 296mm !important; box-shadow: none !important; overflow: hidden !important; overflow-wrap: anywhere; word-break: break-word; }
  li { break-inside: avoid; }
  h2, h3 { break-after: avoid; }
</style></head><body>${source.innerHTML}</body></html>`);
  doc.close();

  // Wait for fonts and the photo so nothing prints in a fallback font or blank.
  await new Promise((r) => setTimeout(r, 50));
  try {
    await Promise.race([doc.fonts?.ready, new Promise((r) => setTimeout(r, 3000))]);
  } catch {
    /* print anyway */
  }
  await Promise.all(
    Array.from(doc.images).map((img) =>
      img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = () => r(null); }),
    ),
  );

  const cleanup = () => setTimeout(() => iframe.remove(), 500);
  win.addEventListener("afterprint", cleanup, { once: true });
  setTimeout(() => iframe.isConnected && iframe.remove(), 120000);

  win.focus();
  win.print();
}
