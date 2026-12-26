import { ApiError } from "./errors";

/** Reads the key from a header (never the URL) and the JSON body. Nothing is stored or logged. */
export async function readRequest(req: Request) {
  const key = req.headers.get("x-api-key")?.trim() ?? "";
  if (key.length < 8 || key.length > 512 || !/^[\x21-\x7e]+$/.test(key)) throw new ApiError("input", "Format API key tidak valid.");
  const body = await req.json().catch(() => null);
  if (!body || typeof body.provider !== "string") throw new ApiError("input", "Request tidak valid.");
  return { key, body };
}

export const errorResponse = (e: ApiError) =>
  Response.json({ error: e.toJSON() }, { status: e.code === "input" ? 400 : 502, headers: { "cache-control": "no-store" } });
