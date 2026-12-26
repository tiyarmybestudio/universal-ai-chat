export type ErrorCode = "invalid_key" | "forbidden" | "quota" | "billing" | "rate_limit" | "model" | "bad_request" | "provider_down" | "network" | "input";

const HINTS: Record<ErrorCode, string> = {
  invalid_key: "Salin ulang API key dari dashboard provider, pastikan belum dicabut, dan pilih provider yang benar.",
  forbidden: "Key dikenali tetapi tidak diizinkan. Cek izin key, status akun/proyek, dan pembatasan wilayah.",
  quota: "Kuota habis. Cek usage dan limit di dashboard provider, atau tunggu kuota direset.",
  billing: "Masalah billing. Isi saldo atau perbarui metode pembayaran di dashboard provider.",
  rate_limit: "Terlalu banyak request. Tunggu sebentar lalu coba lagi.",
  model: "Model tidak tersedia untuk key ini. Pilih model lain.",
  bad_request: "Provider menolak format request. Coba model lain.",
  provider_down: "Server provider sedang bermasalah. Coba lagi nanti.",
  network: "Tidak bisa menghubungi provider. Cek koneksi dan base URL.",
  input: "Periksa kembali isian formulir.",
};

export class ApiError extends Error {
  constructor(public code: ErrorCode, message: string) { super(message); }
  toJSON() { return { code: this.code, message: this.message, hint: HINTS[this.code] }; }
}

/** Never let the key (or a provider's partially masked echo of it) reach the client. */
export const redact = (text: string, key: string) =>
  (key ? text.split(key).join("[API_KEY]") : text).replace(/\S*\*{3,}\S*/g, "[API_KEY]").slice(0, 300);

export function classify(status: number, body: string, key: string): ApiError {
  let message = body;
  try {
    const j = JSON.parse(body);
    const e = Array.isArray(j) ? j[0]?.error : (j.error ?? j);
    message = typeof e === "string" ? e : (e?.message ?? body);
  } catch { /* plain text body */ }
  const code: ErrorCode =
    status === 401 || /API_KEY_INVALID|API key not valid|invalid[_ ]api[_ ]key|incorrect api key|invalid x-api-key/i.test(body) ? "invalid_key"
    : /insufficient_quota|exceeded your current quota/i.test(body) ? "quota"
    : status === 402 || /credit balance is too low|billing_(error|not_active|hard_limit)|insufficient (balance|credit)/i.test(body) ? "billing"
    : status === 429 ? "rate_limit"
    : status === 403 ? "forbidden"
    : status === 404 ? "model"
    : status >= 500 ? "provider_down"
    : "bad_request";
  return new ApiError(code, `HTTP ${status}: ${redact(String(message), key)}`);
}

export const toApiError = (e: unknown, key: string) =>
  e instanceof ApiError ? e : new ApiError("network", redact(e instanceof Error ? e.message : String(e), key));
