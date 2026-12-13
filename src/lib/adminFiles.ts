import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/** Opens a stored CV in a new tab (R2 "resumes/..." keys, older Supabase storage paths, or full URLs). */
export async function openResume(ref: string) {
  if (/^https?:\/\//i.test(ref) && !ref.includes("/resumes/")) { window.open(ref, "_blank", "noopener"); return; }
  const win = window.open("", "_blank");
  try {
    const idx = ref.indexOf("/resumes/");
    const path = idx >= 0 ? ref.substring(idx + 9) : ref;
    let url: string;
    if (path.startsWith("resumes/")) {
      const { data, error } = await supabase.functions.invoke("r2-storage", { body: { action: "presign_get", key: path } });
      if (error || !data?.url) throw new Error(data?.error || "Could not open CV");
      url = data.url;
    } else {
      const { data, error } = await supabase.storage.from("resumes").createSignedUrl(path, 600);
      if (error || !data?.signedUrl) throw new Error("Could not open CV");
      url = data.signedUrl;
    }
    if (win) win.location.href = url; else window.location.href = url;
  } catch (e: any) {
    win?.close();
    toast.error(e.message || "Could not open CV");
  }
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Reads the error text a Supabase function returned, falling back to the generic message. */
export async function fnError(data: any, error: any, fallback: string) {
  let message = data?.error || error?.message || fallback;
  const ctx = error?.context;
  if (ctx?.json) { try { message = (await ctx.clone().json())?.error || message; } catch { /* keep */ } }
  return message as string;
}
