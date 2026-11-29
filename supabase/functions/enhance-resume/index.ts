import { createClient } from "npm:@supabase/supabase-js@2";
import { requireUser } from "../_shared/auth.ts";
import { AIProviderError, chat, cleanLine, friendlyAIError, parseJSON } from "../_shared/ai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function admin() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return url && key ? createClient(url, key) : null;
}

// Admin-controlled settings for the AI resume builder
const SETTING_DEFAULTS: Record<string, string> = {
  resume_ai_enabled: "true",
  resume_ai_summary_enabled: "true",
  resume_ai_skills_enabled: "true",
  resume_ai_experience_enabled: "true",
  resume_ai_cover_letter_enabled: "true",
  resume_ai_model: "deepseek-chat",
  resume_ai_daily_limit: "20",
};

async function getSettings(): Promise<Record<string, string>> {
  const db = admin();
  const merged = { ...SETTING_DEFAULTS };
  if (!db) return merged;
  try {
    const { data } = await db.from("admin_settings").select("key, value").like("key", "resume_ai_%");
    (data || []).forEach((row: { key: string; value: string | null }) => {
      if (row.value) merged[row.key] = row.value;
    });
  } catch (_e) { /* defaults */ }
  return merged;
}

const FEATURE_KEY: Record<string, string> = {
  summary: "resume_ai_summary_enabled",
  skills: "resume_ai_skills_enabled",
  work_experience: "resume_ai_experience_enabled",
  cover_letter: "resume_ai_cover_letter_enabled",
};

async function usedToday(userId: string): Promise<number> {
  const db = admin();
  if (!db) return 0;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const { count } = await db
    .from("ai_agent_logs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "success")
    .like("content_type", "resume_%")
    .gte("created_at", start.toISOString());
  return count || 0;
}

async function log(p: {
  provider: string; type: string; status: "success" | "failed"; durationMs: number;
  promptTokens?: number; completionTokens?: number; error?: string; request?: string; response?: string; userId: string;
}) {
  const db = admin();
  if (!db) return;
  const pt = p.promptTokens || 0, ct = p.completionTokens || 0;
  // DeepSeek list price: $0.27/1M input, $1.10/1M output (close enough for both providers)
  const cost = (pt / 1e6) * 0.27 + (ct / 1e6) * 1.1;
  try {
    await db.from("ai_agent_logs").insert({
      agent_type: p.provider, content_type: `resume_${p.type}`,
      prompt_tokens: pt, completion_tokens: ct, total_tokens: pt + ct, cost,
      duration_ms: p.durationMs, status: p.status, error_message: p.error ?? null,
      request_preview: p.request?.slice(0, 500), response_preview: p.response?.slice(0, 500), user_id: p.userId,
    });
  } catch (e) {
    console.error("Failed to log AI call:", e);
  }
}

interface Ctx {
  full_name?: string;
  headline?: string;
  summary?: string;
  position?: string;
  company?: string;
  description?: string;
  achievements?: string[];
  experience?: { position?: string; company?: string; start_date?: string; end_date?: string; description?: string }[];
  education?: { degree?: string; field?: string; institution?: string }[];
  skills?: string[];
  target_role?: string;
}

const str = (v: unknown, max = 1500) => String(v ?? "").slice(0, max).trim();

function describe(ctx: Ctx): string {
  const lines: string[] = [];
  if (ctx.headline) lines.push(`Headline: ${str(ctx.headline, 120)}`);
  if (ctx.target_role) lines.push(`Target role: ${str(ctx.target_role, 120)}`);
  (ctx.experience || []).slice(0, 6).forEach((e) => {
    lines.push(`Job: ${str(e.position, 120)} at ${str(e.company, 120)} (${str(e.start_date, 20)} to ${str(e.end_date, 20) || "present"}). ${str(e.description, 600)}`);
  });
  (ctx.education || []).slice(0, 4).forEach((e) => lines.push(`Education: ${str(e.degree, 80)} ${str(e.field, 80)}, ${str(e.institution, 120)}`));
  if (ctx.skills?.length) lines.push(`Skills: ${ctx.skills.slice(0, 30).map((s) => str(s, 60)).join(", ")}`);
  if (ctx.summary) lines.push(`Current summary: ${str(ctx.summary, 800)}`);
  return lines.join("\n");
}

const RULES = `Rules:
- Use only facts that appear in the candidate's information. Never invent employers, numbers, percentages, team sizes or results.
- If a number would make a point stronger but none is given, write the point without one.
- Plain, specific, confident language. Start bullets with a strong past-tense verb (present tense for a current job).
- No buzzwords like "results-driven", "synergy", "dynamic", "passionate". No first person ("I", "my").
- No markdown, no emojis, no headings.`;

function prompts(type: string, ctx: Ctx, text: string, lang: "en" | "sq") {
  const language = lang === "sq"
    ? "Write in standard Albanian (gjuha shqipe), with correct ë and ç."
    : "Write in clear international English.";
  const info = describe(ctx) || text;
  switch (type) {
    case "summary":
      return {
        system: `You are an expert CV writer for the Albanian and European job market. ${language}\n${RULES}\nReturn JSON: {"summary": string}. The summary is 2 to 3 sentences, 40 to 70 words.`,
        user: `Write a professional summary for this candidate.\n\n${info}`,
      };
    case "work_experience": {
      const job = [
        `Position: ${str(ctx.position, 120)}`,
        `Company: ${str(ctx.company, 120)}`,
        ctx.description ? `What the candidate wrote: ${str(ctx.description, 1500)}` : "",
        ctx.achievements?.length ? `Existing bullets: ${ctx.achievements.map((a) => str(a, 300)).join(" | ")}` : "",
      ].filter(Boolean).join("\n") || text;
      return {
        system: `You are an expert CV writer for the Albanian and European job market. ${language}\n${RULES}\nReturn JSON: {"bullets": string[]} with 3 to 5 bullets, each one line of 8 to 22 words.`,
        user: `Rewrite this job as strong CV bullet points. Keep every fact the candidate gave.\n\n${job}${ctx.headline ? `\nCandidate headline: ${str(ctx.headline, 120)}` : ""}`,
      };
    }
    case "skills":
      return {
        system: `You are a career advisor for the Albanian and European job market. ${language}\n${RULES}\nReturn JSON: {"skills": string[]} with 8 to 12 short skill names (1 to 4 words each), most relevant first. Do not repeat skills the candidate already lists.`,
        user: `Suggest skills for this candidate.\n\n${info}`,
      };
    case "cover_letter":
      return {
        system: `You are a professional cover letter writer. ${language}\n${RULES}\nReturn JSON: {"letter": string}, 180 to 260 words, paragraphs separated by a blank line.`,
        user: `Write a cover letter.\n\n${info}\n${text}`,
      };
    default:
      return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const started = Date.now();

  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  const userId = auth.userId as string;

  let body: { type?: string; text?: string; context?: Ctx; language?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const type = String(body.type || "");
  const lang: "en" | "sq" = body.language === "sq" ? "sq" : "en";
  const ctx: Ctx = body.context && typeof body.context === "object" ? body.context : {};
  const text = str(body.text, 3000);

  const settings = await getSettings();
  if (settings.resume_ai_enabled !== "true") {
    return json({ error: "AI resume features are currently turned off." }, 403);
  }
  if (FEATURE_KEY[type] && settings[FEATURE_KEY[type]] !== "true") {
    return json({ error: "This AI feature is currently turned off." }, 403);
  }
  const limit = parseInt(settings.resume_ai_daily_limit || "0", 10);
  if (limit > 0 && (await usedToday(userId)) >= limit) {
    return json({
      error: lang === "sq"
        ? `Ke arritur limitin ditor prej ${limit} përdorimesh të AI. Provo përsëri nesër.`
        : `You have reached your daily limit of ${limit} AI generations. Please try again tomorrow.`,
    }, 429);
  }

  const p = prompts(type, ctx, text, lang);
  if (!p) return json({ error: "Unknown AI request type" }, 400);

  try {
    const r = await chat({ system: p.system, user: p.user, model: settings.resume_ai_model, json: true, maxTokens: 900 });
    const out = parseJSON<Record<string, unknown>>(r.content);

    let result: Record<string, unknown> = {};
    if (type === "summary") {
      const summary = cleanLine(String(out.summary ?? ""));
      if (!summary) throw new Error("empty summary");
      result = { summary, enhancedText: summary };
    } else if (type === "work_experience") {
      const bullets = (Array.isArray(out.bullets) ? out.bullets : []).map((b) => cleanLine(String(b))).filter(Boolean).slice(0, 6);
      if (!bullets.length) throw new Error("no bullets");
      result = { bullets, enhancedText: bullets.join("\n") };
    } else if (type === "skills") {
      const have = new Set((ctx.skills || []).map((s) => s.toLowerCase().trim()));
      const skills = (Array.isArray(out.skills) ? out.skills : [])
        .map((s) => cleanLine(String(s)).replace(/[.;]$/, ""))
        .filter((s) => s && s.length <= 40 && !have.has(s.toLowerCase()))
        .slice(0, 12);
      if (!skills.length) throw new Error("no skills");
      result = { skills, enhancedText: skills.join(", ") };
    } else if (type === "cover_letter") {
      const letter = String(out.letter ?? "").replace(/\*\*/g, "").trim();
      if (!letter) throw new Error("empty letter");
      result = { letter, enhancedText: letter };
    }

    await log({
      provider: r.provider, type, status: "success", durationMs: Date.now() - started,
      promptTokens: r.usage.prompt_tokens, completionTokens: r.usage.completion_tokens,
      request: p.user, response: r.content, userId,
    });
    return json(result);
  } catch (e) {
    const provider = e instanceof AIProviderError ? e.provider : "unknown";
    await log({
      provider, type, status: "failed", durationMs: Date.now() - started,
      error: e instanceof Error ? e.message : String(e), request: p.user, userId,
    });
    const status = e instanceof AIProviderError && e.status === 429 ? 429 : 503;
    return json({ error: friendlyAIError(e, lang) }, status);
  }
});
