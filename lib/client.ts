import type { ProviderResult } from "./types";

export type Session = ProviderResult & { key: string; userName: string; endsAt: number };

export function deviceId(): string {
  let id = storage.get("uaic:device", "");
  if (!id) storage.set("uaic:device", (id = crypto.randomUUID()));
  return id;
}

/** Identifies a key for the usage window without storing the key itself. */
export async function hashKey(key: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const clock = (ms: number) => new Date(ms).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export async function api(path: string, key: string, body: unknown, signal?: AbortSignal) {
  const res = await fetch(path, {
    method: "POST", signal,
    headers: { "content-type": "application/json", "x-api-key": key, "x-device-id": deviceId() },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const j = await res.json().catch(() => null);
    throw new Error(j?.error ? `${j.error.message} ${j.error.hint}` : `Server error HTTP ${res.status}`);
  }
  return res;
}

export const storage = {
  get<T>(k: string, fallback: T): T {
    try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return fallback; }
  },
  set(k: string, v: unknown) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked: history stays in memory */ }
  },
};
