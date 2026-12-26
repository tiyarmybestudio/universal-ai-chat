import { ApiError, toApiError } from "../../../lib/errors";
import { errorResponse, readRequest } from "../../../lib/http";
import { getAdapter } from "../../../lib/providers";
import { ping } from "../../../lib/validate";

export const maxDuration = 60;

export async function POST(req: Request) {
  let key = "";
  try {
    const r = await readRequest(req);
    key = r.key;
    if (typeof r.body.model !== "string") throw new ApiError("input", "Model wajib diisi.");
    await ping(await getAdapter(r.body.provider, r.body.baseUrl), key, r.body.model, req.signal);
    return Response.json({ ok: true });
  } catch (e) { return errorResponse(toApiError(e, key)); }
}
