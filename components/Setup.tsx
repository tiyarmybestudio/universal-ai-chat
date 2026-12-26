"use client";
import { useEffect, useRef, useState } from "react";
import { api, clock, deviceId, hashKey, storage, type Session } from "../lib/client";
import { keyWindow } from "../lib/limits";
import { PROVIDERS } from "../lib/providers/names";
import { sseData } from "../lib/sse";
import type { ProviderResult, StepId, ValidateEvent } from "../lib/types";
import Footer from "./Footer";
import Guide from "./Guide";

const STEPS: [StepId, string][] = [
  ["provider", "Provider terdeteksi"], ["auth", "API Key valid"], ["endpoint", "Endpoint ditemukan"],
  ["models", "Model berhasil ditemukan"], ["test", "Tes koneksi berhasil"],
];
type Status = { status: "checking" | "ok" | "fail"; detail?: string };
const COLOR = { idle: "bg-slate-600", checking: "bg-blue-500 animate-pulse", ok: "bg-green-500 scale-110", fail: "bg-red-500" };

export default function Setup({ onStart }: { onStart: (s: Session) => void }) {
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [provider, setProvider] = useState("auto");
  const [baseUrl, setBaseUrl] = useState("");
  const [manualModel, setManualModel] = useState("");
  const [allowMany, setAllowMany] = useState(false);
  const [steps, setSteps] = useState<Partial<Record<StepId, Status>>>({});
  const [result, setResult] = useState<ProviderResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState("");
  const run = useRef<AbortController | null>(null);
  const [users, setUsers] = useState<number | null>(null);
  const counted = useRef(false);

  useEffect(() => { fetch("/api/users").then((r) => r.json()).then((j) => setUsers(j.count)).catch(() => {}); }, []);
  // Count a device once its name is saved and its key passed validation.
  useEffect(() => {
    if (!result || !saved || counted.current) return;
    counted.current = true;
    fetch("/api/users", { method: "POST", body: JSON.stringify({ id: deviceId() }) })
      .then((r) => r.json()).then((j) => setUsers(j.count)).catch(() => {});
  }, [result, saved]);

  useEffect(() => { setName(storage.get("uaic:name", "")); }, []);

  // Any change to the inputs invalidates the previous check.
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    run.current?.abort();
    set(v); setSteps({}); setResult(null); setError(""); setBusy(false);
  };

  async function check() {
    run.current?.abort();
    const ctl = (run.current = new AbortController());
    setBusy(true); setSteps({}); setResult(null); setError("");
    try {
      const res = await api("/api/validate", key.trim(), { provider, baseUrl, manualModel, allowMany }, ctl.signal);
      let finished = false;
      for await (const data of sseData(res.body!)) {
        const e = JSON.parse(data) as ValidateEvent;
        if ("step" in e) setSteps((s) => ({ ...s, [e.step]: e }));
        else {
          finished = true;
          if ("result" in e) setResult(e.result);
          else setError(`${e.error.message} ${e.error.hint}`);
        }
      }
      if (!finished) throw new Error("Pemeriksaan terputus. Coba lagi.");
    } catch (e) {
      if (!ctl.signal.aborted) setError((e as Error).message);
    } finally {
      if (run.current === ctl) setBusy(false);
    }
  }

  async function start() {
    if (!result || !saved) return;
    const ctl = (run.current = new AbortController());
    setBusy(true); setError("");
    setSteps((s) => ({ ...s, test: { status: "checking" } }));
    try {
      const id = await hashKey(key.trim());
      const windows = storage.get<Record<string, number>>("uaic:keys", {});
      const usage = keyWindow(windows[id], Date.now());
      if (!usage.allowed) throw new Error(`Waktu pemakaian key ini habis. Bisa dipakai lagi ${clock(usage.retryAt)}.`);
      await api("/api/test", key.trim(), { provider: result.provider, baseUrl: result.baseUrl, model: result.model }, ctl.signal);
      storage.set("uaic:keys", { ...windows, [id]: usage.start });
      onStart({ ...result, key: key.trim(), userName: saved, endsAt: usage.endsAt });
    } catch (e) {
      if (ctl.signal.aborted) return;
      setSteps((s) => ({ ...s, test: { status: "fail", detail: (e as Error).message } }));
      setError((e as Error).message); setResult(null); setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col px-4">
      <header className="py-8 text-center">
        <h1 className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-3xl font-bold text-transparent">Tes API Key AI Chat</h1>
        <p className="mt-2 text-sm text-slate-400">Pakai API key Anda sendiri.</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); check(); }}>
          <h2 className="font-semibold">API Key Configuration</h2>
          <div className="flex gap-2">
            <input className="input" type={show ? "text" : "password"} value={key} onChange={(e) => edit(setKey)(e.target.value)}
              placeholder="API Key" aria-label="API Key" autoComplete="off" spellCheck={false} />
            <button type="button" className="ghost" onClick={() => setShow(!show)} aria-label={show ? "Sembunyikan API Key" : "Tampilkan API Key"}>
              {show ? "🙈" : "👁"}
            </button>
          </div>
          <select className="input" value={provider} onChange={(e) => edit(setProvider)(e.target.value)} aria-label="Provider">
            <option value="auto">Deteksi otomatis</option>
            {PROVIDERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            <option value="custom">OpenAI-compatible (custom)</option>
          </select>
          {provider === "custom" && (
            <>
              <input className="input" type="url" value={baseUrl} onChange={(e) => edit(setBaseUrl)(e.target.value)} placeholder="https://host/v1" aria-label="Base URL" />
              <input className="input" value={manualModel} onChange={(e) => edit(setManualModel)(e.target.value)} placeholder="Model ID (opsional)" aria-label="Model ID" />
            </>
          )}
          {provider === "auto" && (
            <label className="flex gap-2 text-xs text-slate-400">
              <input type="checkbox" checked={allowMany} onChange={(e) => edit(setAllowMany)(e.target.checked)} />
              Jika format key tidak khas, izinkan key dikirim ke beberapa provider sampai ada yang menerima.
            </label>
          )}
          <div className="flex gap-2">
            <button className="btn flex-1" disabled={busy || key.trim().length < 8}>{busy ? "Memeriksa…" : "CEK API KEY"}</button>
            {key && <button type="button" className="ghost" onClick={() => edit(setKey)("")}>Hapus</button>}
          </div>

          <ul className="space-y-2 pt-1" aria-live="polite">
            {STEPS.map(([id, label]) => {
              const s = steps[id];
              return (
                <li key={id} className="flex items-start gap-3 text-sm">
                  <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] text-white transition ${COLOR[s?.status ?? "idle"]}`}>
                    {s?.status === "ok" ? "✓" : s?.status === "fail" ? "✕" : ""}
                  </span>
                  <span className="min-w-0 break-words">
                    {label}<span className="sr-only">: {s?.status ?? "belum diperiksa"}</span>
                    {s?.detail && <span className="block text-xs text-slate-500">{s.detail}</span>}
                  </span>
                </li>
              );
            })}
          </ul>

          {result && (
            <details className="text-xs text-slate-400">
              <summary className="cursor-pointer">Model & endpoint</summary>
              <p className="mt-2 break-all">Daftar model: {result.listUrl}<br />Chat: {result.chatUrl}</p>
              <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
                {result.models.map((m) => <li key={m.id} className="break-all">{m.name} <code>{m.id}</code> · {m.status}</li>)}
              </ul>
            </details>
          )}
        </form>

        <form className="card h-fit space-y-3" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); setSaved(n); storage.set("uaic:name", n); }}>
          <h2 className="font-semibold">User Profile</h2>
          <input className="input" value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setSaved(""); }}
            placeholder="Masukkan nama pengguna Anda" aria-label="Nama pengguna" />
          <button className="btn w-full" disabled={!name.trim()}>SIMPAN</button>
          {saved && <p className="text-sm text-green-400">✓ Tersimpan sebagai {saved}</p>}
        </form>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}

      <button className="btn mt-4 w-full bg-gradient-to-r from-blue-600 to-violet-600" disabled={!result || !saved || busy} onClick={start}>
        {result && saved && <span className="mr-2 text-green-300">✓</span>}TES API KEY & MULAI CHAT
      </button>

      {users !== null && <p className="mt-4 text-center text-sm text-slate-400">👥 <b className="text-slate-200">{users.toLocaleString("id-ID")}</b> pengguna sudah memakai website ini</p>}

      <details className="card mt-4">
        <summary className="cursor-pointer font-medium">Pemula? Cara dapat API key gratis</summary>
        <div className="mt-3"><Guide /></div>
      </details>

      <details className="mt-4 text-xs leading-relaxed text-slate-500">
        <summary className="cursor-pointer">Keamanan API key</summary>
        <p className="mt-2">Key hanya disimpan di memori tab ini dan hilang saat refresh. Key dikirim lewat HTTPS ke proxy website ini, lalu diteruskan ke provider tanpa disimpan atau dicatat. Operator server secara teknis tetap dapat melihatnya, jadi pakai hanya instance yang Anda percaya.</p>
        <p className="mt-2">Risiko tidak bisa dihilangkan sepenuhnya: script berbahaya (XSS), ekstensi browser, atau perangkat yang terinfeksi dapat membaca key yang Anda ketik. Gunakan key dengan limit belanja dan cabut jika dicurigai bocor.</p>
      </details>
      <div className="mt-auto"><Footer /></div>
    </main>
  );
}
