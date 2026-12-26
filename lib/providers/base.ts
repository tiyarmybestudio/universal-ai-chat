import { ApiError, classify, toApiError } from "../errors";
import type { Message } from "../types";

export type ChatOptions = { model: string; messages: Message[]; system?: string; stream: boolean; maxTokens?: number };

/** One provider = one object with this shape. */
export type Adapter = {
  id: string; name: string; baseUrl: string; listPath: string; chatPath: (model: string, stream: boolean) => string;
  headers: (key: string) => Record<string, string>;
  /** Extra authenticated check for providers whose model list is public. */
  authPath?: string;
  parseModels: (json: any) => { id: string; name: string }[];
  body: (o: ChatOptions) => unknown;
  /** Text in one stream event or full response. Throws on provider error payloads. */
  delta: (json: any) => string;
  full: (json: any) => string;
};

export async function request(key: string, url: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try { res = await fetch(url, { ...init, redirect: "manual", cache: "no-store" }); }
  catch (e) { throw toApiError(e, key); }
  if (res.ok) return res;
  if (res.status >= 300 && res.status < 400) throw new ApiError("network", "Provider mengalihkan (redirect) request. Periksa base URL.");
  throw classify(res.status, await res.text().catch(() => ""), key);
}

export async function listModels(a: Adapter, key: string, signal: AbortSignal) {
  const init = { headers: a.headers(key), signal };
  if (a.authPath) await request(key, a.baseUrl + a.authPath, init);
  const res = await request(key, a.baseUrl + a.listPath, init);
  const json = await res.json().catch(() => { throw new ApiError("bad_request", "Daftar model bukan JSON."); });
  return a.parseModels(json);
}

export const chat = (a: Adapter, key: string, o: ChatOptions, signal: AbortSignal) =>
  request(key, a.baseUrl + a.chatPath(o.model, o.stream), {
    method: "POST", signal, headers: { ...a.headers(key), "content-type": "application/json" },
    body: JSON.stringify(a.body(o)),
  });
