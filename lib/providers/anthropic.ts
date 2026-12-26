import { ApiError } from "../errors";
import type { Adapter } from "./base";

const fail = (j: any) => { if (j?.type === "error") throw new ApiError("provider_down", String(j.error?.message).slice(0, 300)); };

export const anthropic: Adapter = {
  id: "anthropic", name: "Anthropic Claude", baseUrl: "https://api.anthropic.com/v1",
  listPath: "/models?limit=1000",
  chatPath: () => "/messages",
  headers: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
  parseModels: (j) => (j?.data ?? []).map((m: any) => ({ id: m.id, name: m.display_name ?? m.id })),
  body: ({ model, messages, system, stream, maxTokens }) => ({
    model, system, stream, max_tokens: maxTokens ?? 8192,
    messages: messages.map(({ role, content, attachments }) => ({
      role,
      content: !attachments?.length ? content : [...attachments.map((a) => {
        if (!a.mime.startsWith("image/")) throw new ApiError("input", `${a.name}: audio/video hanya bisa dikirim ke Gemini.`);
        return { type: "image", source: { type: "base64", media_type: a.mime, data: a.data } };
      }), { type: "text", text: content }],
    })),
  }),
  delta: (j) => { fail(j); return j?.type === "content_block_delta" && j.delta?.type === "text_delta" ? j.delta.text : ""; },
  full: (j) => { fail(j); return (j?.content ?? []).map((b: any) => (b.type === "text" ? b.text : "")).join(""); },
};
