export const LIMITS = { sessionHours: 5, windowHours: 24, messagesPerHour: 60 };
const HOUR = 3_600_000;

/** A key gets `sessionHours` of use, starting at first use, once per `windowHours`. */
export function keyWindow(start: number | undefined, now: number) {
  const from = start === undefined || now - start >= LIMITS.windowHours * HOUR ? now : start;
  const endsAt = from + LIMITS.sessionHours * HOUR;
  return { start: from, endsAt, allowed: now < endsAt, retryAt: from + LIMITS.windowHours * HOUR };
}

export function takeMessage(times: number[], now: number) {
  const recent = times.filter((t) => now - t < HOUR);
  return recent.length < LIMITS.messagesPerHour
    ? { ok: true, times: [...recent, now], retryAt: now }
    : { ok: false, times: recent, retryAt: recent[0] + HOUR };
}
