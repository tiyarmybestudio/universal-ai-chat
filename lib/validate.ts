import { ApiError, toApiError } from "./errors";
import { chat, listModels } from "./providers/base";
import type { Adapter } from "./providers/base";
import { candidates, getAdapter } from "./providers";
import type { StepId, ValidateEvent } from "./types";

export type ValidateInput = { key: string; provider: string; baseUrl?: string; manualModel?: string; allowMany?: boolean };

/** Real request against the model; succeeds only if text comes back. */
export async function ping(a: Adapter, key: string, model: string, signal: AbortSignal) {
  const res = await chat(a, key, { model, stream: false, maxTokens: 1024, messages: [{ role: "user", content: "Balas satu kata: OK" }] }, signal);
  const json = await res.json().catch(() => null);
  if (!a.full(json).trim()) throw new ApiError("model", "Model merespons tanpa teks.");
}

// Cheap, common chat models first so the test rarely hits a special-purpose one.
const rank = (id: string) => (/mini|flash|haiku|small|instant|lite|8b/i.test(id) ? 0 : 1) + (/preview|exp|pro\b|codex|deep-research/i.test(id) ? 2 : 0);

export async function validate(input: ValidateInput, emit: (e: ValidateEvent) => void, signal: AbortSignal) {
  const { key } = input;
  let step: StepId = "provider";
  const start = (s: StepId) => { step = s; emit({ step: s, status: "checking" }); };
  const ok = (detail: string) => emit({ step, status: "ok", detail });
  try {
    start("provider");
    const ids = input.provider === "auto" ? candidates(key, !!input.allowMany) : [input.provider];
    let adapter: Adapter | undefined;
    let listed: { id: string; name: string }[] | undefined;
    const rejected: string[] = [];
    let lastError: ApiError | undefined;
    for (const id of ids) {
      const a = await getAdapter(id, input.baseUrl);
      try {
        listed = await listModels(a, key, signal);
        adapter = a;
        break;
      } catch (e) {
        const err = toApiError(e, key);
        // Custom endpoints may not implement /models; a manual model ID is then verified by the test.
        if (id === "custom" && err.code === "model" && input.manualModel) { adapter = a; listed = []; break; }
        if (err.code === "invalid_key") { rejected.push(a.name); lastError = err; continue; }
        if (ids.length === 1) { ok(`${a.name} (belum terkonfirmasi)`); start("auth"); }
        throw err;
      }
    }
    if (!adapter || !listed) {
      if (ids.length > 1) throw new ApiError("invalid_key", `Key ditolak oleh: ${rejected.join(", ")}.`);
      ok(`${rejected[0]} (dipilih, key ditolak)`); start("auth");
      throw lastError!;
    }
    ok(adapter.name);

    // For a custom endpoint the model list may be public, so only the test proves authentication.
    const custom = adapter.id === "custom";
    start("auth");
    if (!custom) ok("Autentikasi diterima provider");
    start("endpoint"); ok(adapter.baseUrl);

    start("models");
    if (input.manualModel && !listed.some((m) => m.id === input.manualModel)) listed.unshift({ id: input.manualModel, name: input.manualModel });
    if (!listed.length) throw new ApiError("model", "Tidak ada model chat. Untuk endpoint custom, isi Model ID manual.");
    ok(`${listed.length} model`);

    start("test");
    const order = input.manualModel ? [input.manualModel] : [...listed].sort((x, y) => rank(x.id) - rank(y.id)).slice(0, 5).map((m) => m.id);
    let model = "";
    let failure: ApiError | undefined;
    for (const id of order) {
      try { await ping(adapter, key, id, signal); model = id; break; }
      catch (e) {
        failure = toApiError(e, key);
        if (failure.code !== "model" && failure.code !== "bad_request") break;
      }
    }
    if (!model) {
      if (custom) step = failure!.code === "invalid_key" ? "auth" : "test";
      throw failure!;
    }
    if (custom) { step = "auth"; ok("Autentikasi diterima provider"); step = "test"; }
    ok(model);

    emit({ result: {
      provider: adapter.id, providerName: adapter.name, baseUrl: adapter.baseUrl, model,
      listUrl: adapter.baseUrl + adapter.listPath, chatUrl: adapter.baseUrl + adapter.chatPath(model, true),
      models: listed.map((m) => ({ ...m, status: m.id === model ? "terverifikasi" : "terdaftar" })),
    } });
  } catch (e) {
    const err = toApiError(e, key);
    emit({ step, status: "fail", detail: err.message });
    emit({ error: err.toJSON() });
  }
}
