import { ApiError } from "../errors";
import type { Adapter } from "./base";

const NOT_CHAT = /embed|whisper|tts|transcri|dall-e|image|moderation|audio|realtime|rerank|guard|sora|video|ocr|voxtral|search|babbage|davinci|-instruct$/i;

const fail = (j: any) => { if (j?.error) throw new ApiError("provider_down", String(j.error.message ?? "Error dari provider").slice(0, 300)); };
const text = (c: unknown): string =>
  typeof c === "string" ? c : Array.isArray(c) ? c.map((p: any) => (p?.type === "text" ? p.text : "")).join("") : "";

export function openAICompatible(id: string, name: string, baseUrl: string, extra: Partial<Adapter> = {}): Adapter {
  return {
    id, name, baseUrl, listPath: "/models",
    chatPath: () => "/chat/completions",
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    parseModels: (j) => {
      const list: any[] = Array.isArray(j) ? j : (j?.data ?? []);
      return list
        .filter((m) => m?.id && !NOT_CHAT.test(m.id) && (!m.type || ["chat", "model", "language", "code"].includes(m.type))
          && m.capabilities?.completion_chat !== false && m.active !== false)
        .map((m) => ({ id: m.id, name: m.display_name ?? m.name ?? m.id }));
    },
    body: ({ model, messages, system, stream, maxTokens }) => ({
      model, stream,
      messages: [...(system ? [{ role: "system", content: system }] : []), ...messages.map(({ role, content, attachments }) => ({
        role,
        content: !attachments?.length ? content : [{ type: "text", text: content }, ...attachments.map((a) => {
          if (!a.mime.startsWith("image/")) throw new ApiError("input", `${a.name}: audio/video hanya bisa dikirim ke Gemini.`);
          return { type: "image_url", image_url: { url: `data:${a.mime};base64,${a.data}` } };
        })],
      }))],
      ...(maxTokens && { [id === "openai" ? "max_completion_tokens" : "max_tokens"]: maxTokens }),
    }),
    delta: (j) => { fail(j); return text(j?.choices?.[0]?.delta?.content); },
    full: (j) => { fail(j); return text(j?.choices?.[0]?.message?.content); },
    ...extra,
  };
}
