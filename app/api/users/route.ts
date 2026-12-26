import { allow } from "../../../lib/ratelimit";

// Upstash Redis (Vercel Storage). Without it the counter is hidden rather than faked.
async function redis(command: string[]): Promise<number | null> {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(command), cache: "no-store" })
    .catch(() => null);
  const result = res?.ok ? (await res.json()).result : null;
  return typeof result === "number" ? result : null;
}

const KEY = "tesapikey:users";
const reply = async () => Response.json({ count: await redis(["SCARD", KEY]) }, { headers: { "cache-control": "no-store" } });

export const dynamic = "force-dynamic";
export const GET = reply;

/** Stores only a random per-device id: no name, no API key. */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const id = (await req.json().catch(() => null))?.id;
  if (typeof id === "string" && /^[0-9a-f-]{36}$/.test(id) && allow(`u:${ip}`, 5)) await redis(["SADD", KEY, id]);
  return reply();
}
