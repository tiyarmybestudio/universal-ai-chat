const hits = new Map<string, number[]>();

// shortcut: per server instance, so Vercel can allow more in total; move to Redis or Firewall rules for a hard limit.
export function allow(id: string, max: number, now = Date.now(), windowMs = 60_000): boolean {
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(id) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) return false;
  hits.set(id, [...recent, now]);
  return true;
}
