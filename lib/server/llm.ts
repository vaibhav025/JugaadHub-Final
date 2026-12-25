// Chat models behind one OpenAI-compatible call. Providers are tried in order; one that is rate-limited,
// out of free quota, slow or down is skipped for a while, so the assistant keeps answering.

interface Provider {
  name: string;
  url: string;
  key: string | undefined;
  models: string[];
  /** Extra request fields that keep "thinking" models fast. */
  extra: (model: string) => Record<string, unknown>;
}

export interface LlmTool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}
export interface LlmReply {
  text: string;
  call?: { name: string; args: Record<string, unknown> };
  provider: string;
}

const list = (value: string | undefined, fallback: string) =>
  (value || fallback).split(",").map((m) => m.trim()).filter(Boolean);

const providers = (): Provider[] => [
  {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: process.env.GROQ_API_KEY,
    models: list(process.env.GROQ_MODELS, "openai/gpt-oss-20b,llama-3.3-70b-versatile"),
    extra: (m) => (m.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
  },
  {
    name: "gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: process.env.GEMINI_API_KEY,
    models: list(process.env.GEMINI_MODELS, "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-flash-lite-latest"),
    extra: () => ({ reasoning_effort: "minimal" }),
  },
  {
    name: "openrouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    key: process.env.OPENROUTER_API_KEY,
    models: list(process.env.OPENROUTER_MODELS, "openrouter/free"),
    extra: () => ({}),
  },
];

const ATTEMPT_MS = 6_000;
const TOTAL_MS = 12_000;
const restingUntil = new Map<string, number>();

function restFor(status: number, retryAfter: string | null) {
  if (status === 429) return Math.min(Math.max(Number(retryAfter) || 60, 5), 3600) * 1000;
  if (status === 0 || status >= 500) return 30_000;
  return 10 * 60_000; // wrong key, unknown model, unsupported option: retrying soon won't help
}

/** Asks the first healthy model. Returns null when none can answer, so the caller can fall back. */
export async function askLlm(system: string, user: string, tools: LlmTool[], now = () => Date.now()): Promise<LlmReply | null> {
  const deadline = now() + TOTAL_MS;
  for (const p of providers()) {
    if (!p.key) continue;
    for (const model of p.models) {
      const id = `${p.name}:${model}`;
      const left = deadline - now();
      if (left < 1000) return null;
      if ((restingUntil.get(id) ?? 0) > now()) continue;

      let status = 0;
      let retryAfter: string | null = null;
      try {
        const res = await fetch(p.url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            tools,
            max_tokens: 500,
            temperature: 0.3,
            ...p.extra(model),
          }),
          signal: AbortSignal.timeout(Math.min(ATTEMPT_MS, left)),
        });
        status = res.status;
        retryAfter = res.headers.get("retry-after");
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: { message?: { content?: string | null; tool_calls?: { function?: { name?: string; arguments?: string } }[] } }[];
          };
          const msg = data.choices?.[0]?.message;
          const fn = msg?.tool_calls?.[0]?.function;
          if (fn?.name) return { text: "", call: { name: fn.name, args: JSON.parse(fn.arguments || "{}") }, provider: id };
          if (msg?.content?.trim()) return { text: msg.content.trim(), provider: id };
          status = 0; // an empty answer is no answer
        }
      } catch {
        status = 0; // timeout, network error or malformed reply
      }
      restingUntil.set(id, now() + restFor(status, retryAfter));
      console.warn(`[ai] ${id} skipped (${status || "no reply"})`);
    }
  }
  return null;
}

/** Tests only. */
export const resetLlmState = () => restingUntil.clear();
