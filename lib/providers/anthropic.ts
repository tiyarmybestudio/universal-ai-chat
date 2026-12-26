import { ApiError } from "../errors";
import type { Adapter } from "./base";

const fail = (j: any) => { if (j?.type === "error") throw new ApiError("provider_down", String(j.error?.message).slice(0, 300)); };

export const anthropic: Adapter = {
  id: "anthropic", name: "Anthropic Claude", baseUrl: "https://api.anthropic.com/v1",
  listPath: "/models?limit=1000",
  chatPath: () => "/messages",
  headers: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
  parseModels: (j) => (j?.data ?? []).map((m: any) => ({ id: m.id, name: m.display_name ?? m.id })),
  body: ({ model, messages, system, stream, maxTokens }) => ({ model, messages, system, stream, max_tokens: maxTokens ?? 8192 }),
  delta: (j) => { fail(j); return j?.type === "content_block_delta" && j.delta?.type === "text_delta" ? j.delta.text : ""; },
  full: (j) => { fail(j); return (j?.content ?? []).map((b: any) => (b.type === "text" ? b.text : "")).join(""); },
};
