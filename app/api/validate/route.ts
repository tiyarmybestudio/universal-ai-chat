import { toApiError } from "../../../lib/errors";
import { errorResponse, readRequest } from "../../../lib/http";
import { sseResponse } from "../../../lib/sse";
import { validate } from "../../../lib/validate";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { key, body } = await readRequest(req);
    return sseResponse((send) => validate({
      key, provider: body.provider, baseUrl: String(body.baseUrl ?? ""),
      manualModel: String(body.manualModel ?? "").trim(), allowMany: body.allowMany === true,
    }, send, req.signal));
  } catch (e) { return errorResponse(toApiError(e, "")); }
}
