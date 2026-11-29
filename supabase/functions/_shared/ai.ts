// Shared chat-completion helper for the resume AI functions.
// Tries the admin-selected provider first and falls back to the other one
// when it is out of credit, rate limited or down, so one empty account does
// not silently break every AI feature.

export interface ChatUsage {
  prompt_tokens: number;
  completion_tokens: number;
}

export interface ChatResult {
  content: string;
  usage: ChatUsage;
  provider: "deepseek" | "lovable";
}

export class AIProviderError extends Error {
  status: number;
  provider: string;
  constructor(message: string, status: number, provider: string) {
    super(message);
    this.status = status;
    this.provider = provider;
  }
}

interface ChatOptions {
  system: string;
  user: string;
  model?: string; // admin setting, e.g. "deepseek-chat" or "google/gemini-2.5-flash"
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}

type Provider = {
  name: "deepseek" | "lovable";
  url: string;
  key: string;
  model: string;
};

function providers(model = "deepseek-chat"): Provider[] {
  const deepseekKey = Deno.env.get("DEEPSEEK_API_KEY");
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const list: Provider[] = [];
  if (deepseekKey) {
    list.push({
      name: "deepseek",
      url: "https://api.deepseek.com/chat/completions",
      key: deepseekKey,
      model: model.startsWith("deepseek") ? model : "deepseek-chat",
    });
  }
  if (lovableKey) {
    list.push({
      name: "lovable",
      url: "https://ai.gateway.lovable.dev/v1/chat/completions",
      key: lovableKey,
      model: model.startsWith("google/") || model.startsWith("openai/") ? model : "google/gemini-2.5-flash",
    });
  }
  // Honour the admin's choice of provider by putting it first.
  if (!model.startsWith("deepseek")) list.reverse();
  return list;
}

/** Calls the first working provider. Throws AIProviderError when all fail. */
export async function chat(opts: ChatOptions): Promise<ChatResult> {
  const list = providers(opts.model);
  if (!list.length) throw new AIProviderError("No AI provider is configured", 503, "none");

  let last: AIProviderError | null = null;
  for (const p of list) {
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: p.model,
          messages: [
            { role: "system", content: opts.system },
            { role: "user", content: opts.user },
          ],
          temperature: opts.temperature ?? 0.6,
          max_tokens: opts.maxTokens ?? 1200,
          ...(opts.json ? { response_format: { type: "json_object" } } : {}),
        }),
      });
      if (!res.ok) {
        const body = (await res.text()).slice(0, 300);
        const reason = res.status === 402 ? "out of credit" : res.status === 429 ? "rate limited" : `HTTP ${res.status}`;
        console.error(`AI provider ${p.name} failed: ${reason} ${body}`);
        last = new AIProviderError(`${p.name}: ${reason}`, res.status, p.name);
        continue; // try the next provider
      }
      const data = await res.json();
      const content: string = data?.choices?.[0]?.message?.content ?? "";
      if (!content.trim()) {
        last = new AIProviderError(`${p.name}: empty response`, 502, p.name);
        continue;
      }
      return {
        content,
        usage: {
          prompt_tokens: data?.usage?.prompt_tokens ?? 0,
          completion_tokens: data?.usage?.completion_tokens ?? 0,
        },
        provider: p.name,
      };
    } catch (e) {
      console.error(`AI provider ${p.name} error:`, e);
      last = new AIProviderError(`${p.name}: ${e instanceof Error ? e.message : "network error"}`, 502, p.name);
    }
  }
  throw last ?? new AIProviderError("AI request failed", 502, "unknown");
}

/** Parses a JSON reply, tolerating code fences or text around the object. */
export function parseJSON<T = unknown>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new Error("The AI reply was not valid JSON");
  }
}

/** Strips list markers, markdown emphasis and quotes from one line of AI text. */
export function cleanLine(s: string): string {
  return String(s ?? "")
    .replace(/^\s*(?:[-*•▪◦–]|\d+[.)])\s+/, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/^["']|["']$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Message shown to users when every provider failed (never mentions billing). */
export function friendlyAIError(e: unknown, lang: "en" | "sq" = "en"): string {
  const status = e instanceof AIProviderError ? e.status : 500;
  if (status === 429) {
    return lang === "sq"
      ? "Asistenti AI është i ngarkuar. Provo përsëri pas pak minutash."
      : "The AI assistant is busy right now. Please try again in a few minutes.";
  }
  return lang === "sq"
    ? "Asistenti AI nuk është i disponueshëm për momentin. Provo përsëri më vonë."
    : "The AI assistant is temporarily unavailable. Please try again later.";
}
