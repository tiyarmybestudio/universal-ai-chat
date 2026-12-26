import { ApiError } from "../errors";
import { safeBaseUrl } from "../safe-url";
import { anthropic } from "./anthropic";
import type { Adapter } from "./base";
import { gemini } from "./gemini";
import { openAICompatible as oa } from "./openai";

/** Add a provider here (and a prefix hint below if it has a distinctive one). */
export const PROVIDERS: Adapter[] = [
  oa("openai", "OpenAI", "https://api.openai.com/v1"),
  anthropic,
  gemini,
  oa("groq", "Groq", "https://api.groq.com/openai/v1"),
  oa("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", { authPath: "/key" }),
  oa("deepseek", "DeepSeek", "https://api.deepseek.com"),
  oa("mistral", "Mistral", "https://api.mistral.ai/v1"),
  oa("together", "Together AI", "https://api.together.ai/v1"),
  oa("xai", "xAI", "https://api.x.ai/v1"),
  oa("cerebras", "Cerebras", "https://api.cerebras.ai/v1"),
];

// Order matters. Prefixes only pick whom to ask; the provider's response confirms.
const HINTS: [RegExp, string[]][] = [
  [/^sk-ant-/, ["anthropic"]], [/^sk-or-/, ["openrouter"]], [/^sk-(proj|svcacct|admin)-/, ["openai"]],
  [/^(AIza|AQ\.)/, ["gemini"]], [/^gsk_/, ["groq"]], [/^xai-/, ["xai"]], [/^csk-/, ["cerebras"]], [/^tgp_/, ["together"]],
  [/^sk-/, ["openai", "deepseek"]],
];

/** Which providers may receive the key. More than one needs the user's consent. */
export function candidates(key: string, allowMany: boolean): string[] {
  const hit = HINTS.find(([re]) => re.test(key))?.[1];
  if (hit?.length === 1) return hit;
  if (!allowMany)
    throw new ApiError("input", `Format key tidak khas${hit ? ` (bisa ${hit.join(" atau ")})` : ""}. Pilih provider secara manual, atau centang izin deteksi multi-provider.`);
  return hit ?? PROVIDERS.map((p) => p.id);
}

export async function getAdapter(id: string, baseUrl?: string): Promise<Adapter> {
  if (id === "custom") return oa("custom", "OpenAI-compatible (custom)", await safeBaseUrl(baseUrl ?? ""));
  const found = PROVIDERS.find((p) => p.id === id);
  if (!found) throw new ApiError("input", "Provider tidak dikenal.");
  return found;
}
