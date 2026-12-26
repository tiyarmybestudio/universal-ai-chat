import { ApiError } from "../errors";
import type { Adapter } from "./base";

const read = (j: any): string => {
  if (j?.error) throw new ApiError("provider_down", String(j.error.message).slice(0, 300));
  if (j?.promptFeedback?.blockReason) throw new ApiError("bad_request", `Diblokir Gemini: ${j.promptFeedback.blockReason}`);
  return (j?.candidates?.[0]?.content?.parts ?? []).map((p: any) => (p.thought ? "" : (p.text ?? ""))).join("");
};

export const gemini: Adapter = {
  id: "gemini", name: "Google Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  listPath: "/models?pageSize=1000",
  chatPath: (model, stream) => `/models/${encodeURIComponent(model)}:${stream ? "streamGenerateContent?alt=sse" : "generateContent"}`,
  headers: (key) => ({ "x-goog-api-key": key }), // header, never ?key= in the URL
  parseModels: (j) => (j?.models ?? [])
    .filter((m: any) => m.supportedGenerationMethods?.includes("generateContent") && !/image|tts|audio|embed|robotics|computer-use/i.test(m.name))
    .map((m: any) => ({ id: m.name.replace(/^models\//, ""), name: m.displayName ?? m.name })),
  body: ({ messages, system, maxTokens }) => ({
    contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }, ...(m.attachments ?? []).map((a) => ({ inlineData: { mimeType: a.mime, data: a.data } }))] })),
    ...(system && { systemInstruction: { parts: [{ text: system }] } }),
    ...(maxTokens && { generationConfig: { maxOutputTokens: maxTokens } }),
  }),
  delta: read,
  full: read,
};
