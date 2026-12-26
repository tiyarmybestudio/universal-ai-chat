import { ApiError } from "./errors";
import { allow } from "./ratelimit";

/** Reads the key from a header (never the URL) and the JSON body. Nothing is stored or logged. */
export async function readRequest(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const device = req.headers.get("x-device-id")?.slice(0, 64) || "none";
  // The device id comes from the client, so the IP limit backs it up.
  if (!allow(`d:${ip}:${device}`, 20) || !allow(`ip:${ip}`, 60)) throw new ApiError("rate_limit", "Batas request per menit tercapai.");
  const key = req.headers.get("x-api-key")?.trim() ?? "";
  if (key.length < 8 || key.length > 512 || !/^[\x21-\x7e]+$/.test(key)) throw new ApiError("input", "Format API key tidak valid.");
  const body = await req.json().catch(() => null);
  if (!body || typeof body.provider !== "string") throw new ApiError("input", "Request tidak valid.");
  return { key, body };
}

export const errorResponse = (e: ApiError) =>
  Response.json({ error: e.toJSON() }, { status: e.code === "input" ? 400 : e.code === "rate_limit" ? 429 : 502, headers: { "cache-control": "no-store" } });
