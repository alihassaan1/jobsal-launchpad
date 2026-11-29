import { createClient } from "npm:@supabase/supabase-js@2";
import { Buffer } from "node:buffer";
import { requireUser } from "../_shared/auth.ts";
import { AIProviderError, chat, cleanLine, friendlyAIError, parseJSON } from "../_shared/ai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MAX_BYTES = 5 * 1024 * 1024;

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/^data:[^,]*,/, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function extractText(bytes: Uint8Array, name: string, mime: string): Promise<string> {
  const lower = name.toLowerCase();
  if (mime === "application/pdf" || lower.endsWith(".pdf")) {
    const { extractText, getDocumentProxy } = await import("npm:unpdf@0.12.1");
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    return String(text);
  }
  if (lower.endsWith(".docx") || mime.includes("wordprocessingml")) {
    const mammoth = await import("npm:mammoth@1.8.0");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return value;
  }
  if (lower.endsWith(".txt") || mime.startsWith("text/")) return new TextDecoder().decode(bytes);
  throw new Error("unsupported");
}

const SYSTEM = `You extract structured data from CV/resume text. Return JSON only, exactly this shape:
{"personal_info":{"full_name":"","email":"","phone":"","location":"","linkedin":"","portfolio":""},
"headline":"","summary":"",
"experience":[{"company":"","position":"","location":"","start_date":"","end_date":"","current":false,"description":"","achievements":[""]}],
"education":[{"institution":"","degree":"","field":"","start_date":"","end_date":"","gpa":""}],
"skills":[""],"certifications":[{"name":"","issuer":"","date":""}],"languages":[""]}
Rules:
- Copy facts exactly as written; never invent or improve anything. Leave a field "" when it is missing.
- Dates as "YYYY-MM" when month and year are known, "YYYY" when only the year is known. A job still held: end_date "" and current true.
- headline = the candidate's current or target job title.
- achievements = the bullet points of each job, one per item, without bullet symbols. description = any non-bullet text for that job.
- languages like "English (C1)" or "Albanian (Native)" when a level is given.
- Keep the CV's original language (Albanian or English).`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  const userId = auth.userId as string;
  const started = Date.now();

  let body: { resumeText?: string; fileBase64?: string; fileName?: string; mimeType?: string; language?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const lang = body.language === "sq" ? "sq" : "en";

  let text = String(body.resumeText ?? "");
  if (!text && body.fileBase64) {
    const bytes = b64ToBytes(body.fileBase64);
    if (bytes.length > MAX_BYTES) return json({ error: "The file must be smaller than 5 MB." }, 400);
    try {
      text = await extractText(bytes, String(body.fileName ?? ""), String(body.mimeType ?? ""));
    } catch (e) {
      console.error("extract failed", e);
      return json({
        error: lang === "sq"
          ? "Nuk mund ta lexojmë këtë skedar. Ngarko një PDF ose DOCX me tekst (jo foto të skanuar)."
          : "We couldn't read this file. Upload a PDF or DOCX that contains text (not a scanned photo).",
      }, 422);
    }
  }
  text = text.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20000);
  if (text.length < 80) {
    return json({
      error: lang === "sq"
        ? "Skedari duket bosh ose është një foto e skanuar. Ngarko një CV me tekst."
        : "This file looks empty or is a scanned image. Please upload a CV that contains text.",
    }, 422);
  }

  let settingsModel = "deepseek-chat";
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const db = url && key ? createClient(url, key) : null;
  if (db) {
    const { data } = await db.from("admin_settings").select("value").eq("key", "resume_ai_model").maybeSingle();
    if (data?.value) settingsModel = data.value;
  }

  try {
    const r = await chat({ system: SYSTEM, user: `CV text:\n\n${text}`, model: settingsModel, json: true, maxTokens: 3500, temperature: 0.1 });
    const raw = parseJSON<Record<string, any>>(r.content);
    const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const arr = (v: unknown) => (Array.isArray(v) ? v : []);
    const pi = raw.personal_info || {};
    const parsedData = {
      personal_info: {
        full_name: s(pi.full_name), email: s(pi.email), phone: s(pi.phone),
        location: s(pi.location), linkedin: s(pi.linkedin), portfolio: s(pi.portfolio),
      },
      headline: s(raw.headline),
      summary: s(raw.summary),
      experience: arr(raw.experience).map((e: any) => ({
        company: s(e?.company), position: s(e?.position), location: s(e?.location),
        start_date: s(e?.start_date), end_date: e?.current ? "" : s(e?.end_date), current: !!e?.current,
        description: s(e?.description),
        achievements: arr(e?.achievements).map((a) => cleanLine(String(a))).filter(Boolean),
      })).filter((e: any) => e.company || e.position),
      education: arr(raw.education).map((e: any) => ({
        institution: s(e?.institution), degree: s(e?.degree), field: s(e?.field),
        start_date: s(e?.start_date), end_date: s(e?.end_date), gpa: s(e?.gpa),
      })).filter((e: any) => e.institution || e.degree),
      skills: arr(raw.skills).map((x) => cleanLine(String(x))).filter(Boolean).slice(0, 40),
      certifications: arr(raw.certifications).map((c: any) => ({ name: s(c?.name), issuer: s(c?.issuer), date: s(c?.date) })).filter((c: any) => c.name),
      languages: arr(raw.languages).map((x) => cleanLine(String(x))).filter(Boolean),
    };
    if (db) {
      await db.from("ai_agent_logs").insert({
        agent_type: r.provider, content_type: "resume_parse", prompt_tokens: r.usage.prompt_tokens,
        completion_tokens: r.usage.completion_tokens, total_tokens: r.usage.prompt_tokens + r.usage.completion_tokens,
        cost: (r.usage.prompt_tokens / 1e6) * 0.27 + (r.usage.completion_tokens / 1e6) * 1.1,
        duration_ms: Date.now() - started, status: "success", user_id: userId,
        request_preview: `CV import, ${text.length} characters`,
      }).then(() => {}, () => {});
    }
    return json({ parsedData });
  } catch (e) {
    console.error("parse-resume failed:", e);
    if (db) {
      await db.from("ai_agent_logs").insert({
        agent_type: e instanceof AIProviderError ? e.provider : "unknown", content_type: "resume_parse",
        status: "failed", duration_ms: Date.now() - started, user_id: userId,
        error_message: e instanceof Error ? e.message : String(e),
      }).then(() => {}, () => {});
    }
    return json({ error: friendlyAIError(e, lang) }, e instanceof AIProviderError && e.status === 429 ? 429 : 503);
  }
});
