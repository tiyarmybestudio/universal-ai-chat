import type { ProviderResult } from "./types";

export type Session = ProviderResult & { key: string; userName: string };

export async function api(path: string, key: string, body: unknown, signal?: AbortSignal) {
  const res = await fetch(path, {
    method: "POST", signal,
    headers: { "content-type": "application/json", "x-api-key": key },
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
