import { ApiError, toApiError } from "../../../lib/errors";
import { errorResponse, readRequest } from "../../../lib/http";
import { getAdapter } from "../../../lib/providers";
import { chat } from "../../../lib/providers/base";
import { sseData, sseResponse } from "../../../lib/sse";
import type { Message } from "../../../lib/types";

// shortcut: Vercel cuts replies longer than this; raise it if your plan allows.
export const maxDuration = 60;

export async function POST(req: Request) {
  let key = "";
  try {
    const r = await readRequest(req);
    key = r.key;
    const { provider, baseUrl, model, userName } = r.body;
    const messages: Message[] = r.body.messages;
    if (typeof model !== "string" || !Array.isArray(messages) || !messages.length
      || !messages.every((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string"
        && (m.attachments === undefined || (Array.isArray(m.attachments) && m.attachments.every((a) =>
          typeof a?.name === "string" && typeof a.data === "string" && /^(image|audio|video)\/[\w.+-]+$/.test(a.mime))))))
      throw new ApiError("input", "Pesan tidak valid.");

    const adapter = await getAdapter(provider, baseUrl);
    const system = `Nama pengguna: ${String(userName ?? "").slice(0, 60)}. Sapa dengan namanya bila wajar. Gunakan Markdown.`;
    const options = { model, messages, system };
    let upstream: Response;
    try { upstream = await chat(adapter, key, { ...options, stream: true }, req.signal); }
    catch (e) {
      if (!(e instanceof ApiError && e.code === "bad_request" && /stream/i.test(e.message))) throw e;
      upstream = await chat(adapter, key, { ...options, stream: false }, req.signal);
    }

    return sseResponse(async (send) => {
      try {
        if (upstream.headers.get("content-type")?.includes("event-stream")) {
          for await (const data of sseData(upstream.body!)) {
            if (data === "[DONE]") break;
            const t = adapter.delta(JSON.parse(data));
            if (t) send({ t });
          }
        } else send({ t: adapter.full(await upstream.json()) });
        send({ done: true });
      } catch (e) { send({ error: toApiError(e, key).toJSON() }); }
    });
  } catch (e) { return errorResponse(toApiError(e, key)); }
}
