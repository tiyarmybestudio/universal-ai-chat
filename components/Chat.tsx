"use client";
import { useEffect, useRef, useState } from "react";
import { api, clock, storage, type Session } from "../lib/client";
import { MAX_BINARY, prepare, type Attachment } from "../lib/files";
import { takeMessage } from "../lib/limits";
import { sseData } from "../lib/sse";
import type { Binary, Message } from "../lib/types";
import AttachmentView from "./AttachmentView";
import Footer from "./Footer";
import Markdown, { CopyButton } from "./Markdown";
import Menu from "./Menu";
import ModelPicker from "./ModelPicker";

type Msg = Omit<Message, "attachments"> & { error?: string; files?: Attachment[] };
type Conversation = { id: string; title: string; messages: Msg[] };
const STARTERS = ["Bantu saya mengerjakan tugas: ", "Temani saya ngobrol dong.", "Tes: sebutkan model apa kamu.", "Bantu rencanakan proyek saya: "];

// Attachment contents are too big for localStorage, so only their names are kept.
const slim = (all: Conversation[]) => all.map((c) => ({ ...c, messages: c.messages.map((m) => ({ ...m, files: m.files?.map(({ name, mime }) => ({ name, mime })) })) }));

/** Turns stored messages into API messages, keeping the newest attachments within the request size limit. */
function outgoing(history: Msg[]): Message[] {
  let budget = MAX_BINARY;
  return [...history].reverse().map(({ role, content, files }) => {
    const binaries: Binary[] = [];
    let text = content;
    for (const f of files ?? []) {
      if (f.text) text += `\n\n[File: ${f.name}]\n\`\`\`\n${f.text}\n\`\`\``;
      const parts = f.data ? [{ name: f.name, mime: f.mime, data: f.data }] : (f.images ?? []).map((data) => ({ name: f.name, mime: "image/jpeg", data }));
      for (const p of parts) {
        if (p.data.length <= budget) { budget -= p.data.length; binaries.push(p); }
        else text += `\n[Lampiran ${f.name} tidak disertakan: melebihi batas ukuran]`;
      }
    }
    return { role, content: text, ...(binaries.length && { attachments: binaries }) };
  }).reverse().filter((m) => m.content || m.attachments);
}

const blank = (): Conversation => ({ id: crypto.randomUUID(), title: "Chat baru", messages: [] });

export default function Chat({ session, onChange, onLogout }: { session: Session; onChange: (s: Session) => void; onLogout: () => void }) {
  const storeKey = `uaic:chats:${session.userName}`;
  const [chats, setChats] = useState<Conversation[]>(() => {
    const saved = storage.get<Conversation[]>(storeKey, []);
    return saved.length ? saved : [blank()];
  });
  const [activeId, setActiveId] = useState(chats[0].id);
  const [input, setInput] = useState("");
  const [busyId, setBusyId] = useState("");
  const [menu, setMenu] = useState(false);
  const [profile, setProfile] = useState(false);
  const [plus, setPlus] = useState(false);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [reading, setReading] = useState(false);
  const [listening, setListening] = useState(false);
  const recognition = useRef<any>(null);
  const [switching, setSwitching] = useState(false);
  const [notice, setNotice] = useState("");
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const active = chats.find((c) => c.id === activeId) ?? chats[0];
  const busy = !!busyId;
  const model = session.models.find((m) => m.id === session.model);

  useEffect(() => { if (!busy) storage.set(storeKey, slim(chats)); }, [chats, busy, storeKey]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [active.messages]);
  useEffect(() => () => { abort.current?.abort(); recognition.current?.abort(); speechSynthesis?.cancel(); }, []);
  // Sessions are temporary: leave when the key's time is up.
  useEffect(() => {
    const t = setTimeout(() => { alert("Waktu sesi API key ini sudah habis."); onLogout(); }, Math.max(0, session.endsAt - Date.now()));
    return () => clearTimeout(t);
  }, [session.endsAt, onLogout]);

  async function attach(list: FileList | null) {
    if (!list?.length) return;
    setPlus(false); setNotice(""); setReading(true);
    for (const file of Array.from(list).slice(0, 5)) {
      try { const a = await prepare(file); setFiles((f) => [...f, a].slice(0, 5)); }
      catch (e) { setNotice((e as Error).message); }
    }
    setReading(false);
  }

  function dictate() {
    setPlus(false); setNotice("");
    const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!Recognition) return setNotice("Browser ini tidak mendukung speech to text. Coba Chrome.");
    const r = (recognition.current = new Recognition());
    r.lang = "id-ID";
    r.onresult = (e: any) => setInput((v) => `${v} ${e.results[0][0].transcript}`.trim());
    r.onerror = (e: any) => setNotice(`Suara gagal: ${e.error}. Pastikan izin mikrofon aktif.`);
    r.onend = () => setListening(false);
    r.start(); setListening(true);
  }

  function speak(text: string) {
    if (speechSynthesis.speaking) return speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g, " kode ").replace(/[#*_`>]/g, ""));
    u.lang = "id-ID";
    speechSynthesis.speak(u);
  }

  function download() {
    const body = active.messages.map((m) => `## ${m.role === "user" ? session.userName : "AI"}\n\n${m.content}`).join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/markdown" }));
    a.download = "chat.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** Per-device hourly message limit. */
  function withinLimit() {
    const r = takeMessage(storage.get<number[]>("uaic:sent", []), Date.now());
    storage.set("uaic:sent", r.times);
    if (!r.ok) setNotice(`Batas pesan per jam tercapai. Coba lagi ${clock(r.retryAt)}.`);
    return r.ok;
  }

  const update = (id: string, fn: (c: Conversation) => Conversation) => setChats((all) => all.map((c) => (c.id === id ? fn(c) : c)));

  async function generate(id: string, history: Msg[]) {
    const ctl = (abort.current = new AbortController());
    setBusyId(id);
    let reply: Msg = { role: "assistant", content: "" };
    const paint = () => update(id, (c) => ({ ...c, messages: [...history, { ...reply }] }));
    paint();
    try {
      const res = await api("/api/chat", session.key, {
        provider: session.provider, baseUrl: session.baseUrl, model: session.model, userName: session.userName,
        messages: outgoing(history),
      }, ctl.signal);
      let done = false;
      for await (const data of sseData(res.body!)) {
        const e = JSON.parse(data);
        if (e.t) { reply.content += e.t; paint(); }
        if (e.error) throw new Error(`${e.error.message} ${e.error.hint}`);
        done ||= !!e.done;
      }
      if (!done) reply.error = "Respons terputus sebelum selesai. Tekan Regenerate.";
      else if (!reply.content) reply.error = "Model tidak mengembalikan teks.";
    } catch (e) {
      reply.error = ctl.signal.aborted ? "Dihentikan." : (e as Error).message;
    }
    paint();
    setBusyId("");
  }

  function send() {
    const text = input.trim();
    if ((!text && !files.length) || busy || reading || !withinLimit()) return;
    setInput(""); setFiles([]); setNotice("");
    if (!active.messages.length) update(active.id, (c) => ({ ...c, title: (text || files[0].name).slice(0, 40) }));
    generate(active.id, [...active.messages, { role: "user", content: text, files }]);
  }

  function remove(id: string) {
    if (!confirm("Hapus percakapan ini?")) return;
    if (id === busyId) abort.current?.abort();
    const rest = chats.filter((c) => c.id !== id);
    const next = rest.length ? rest : [blank()];
    setChats(next);
    if (id === activeId) setActiveId(next[0].id);
  }

  function newChat() {
    const c = blank();
    setChats([c, ...chats]); setActiveId(c.id); setMenu(false);
  }

  // A listed model is only used after it answers a real test request.
  async function pick(id: string) {
    setNotice("");
    const target = session.models.find((m) => m.id === id)!;
    if (target.status === "terverifikasi") return onChange({ ...session, model: id });
    setSwitching(true);
    try {
      await api("/api/test", session.key, { provider: session.provider, baseUrl: session.baseUrl, model: id });
      onChange({ ...session, model: id, models: session.models.map((m) => (m.id === id ? { ...m, status: "terverifikasi" } : m)) });
    } catch (e) {
      const message = (e as Error).message;
      // Drop only models the provider itself rejects, not on quota or network trouble.
      if (/HTTP (400|403|404)|tanpa teks/.test(message)) onChange({ ...session, models: session.models.filter((m) => m.id !== id) });
      setNotice(`${target.name} tidak bisa dipakai: ${message}`);
    } finally { setSwitching(false); }
  }

  const last = active.messages.length - 1;

  return (
    <div className="flex h-dvh">
      {menu && <div className="fixed inset-0 z-10 bg-black/60 md:hidden" onClick={() => setMenu(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-20 flex w-72 flex-col gap-2 border-r border-white/10 bg-[#0b0f1e] p-3 transition-transform md:static md:translate-x-0 ${menu ? "" : "-translate-x-full"}`}>
        <button className="btn" onClick={newChat}>+ Chat baru</button>
        <nav className="flex-1 space-y-1 overflow-y-auto">
          {chats.map((c) => (
            <div key={c.id} className={`flex items-center rounded-lg ${c.id === active.id ? "bg-white/10" : "hover:bg-white/5"}`}>
              <button className="min-w-0 flex-1 truncate p-2 text-left text-sm" onClick={() => { setActiveId(c.id); setMenu(false); }}>{c.title}</button>
              <button className="p-2 text-slate-500 hover:text-red-400" onClick={() => remove(c.id)} aria-label={`Hapus ${c.title}`}>✕</button>
            </div>
          ))}
        </nav>
        <button type="button" className="ghost" onClick={download} disabled={!active.messages.length}>⬇ Unduh chat ini</button>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-white/10 p-2">
          <button className="ghost md:hidden" onClick={() => setMenu(true)} aria-label="Riwayat">🕘</button>
          <ModelPicker models={session.models} active={session.model} disabled={busy || switching} onPick={pick} />
          <button className="ghost" onClick={() => setProfile(true)} aria-label="Menu">☰</button>
          <p className="w-full truncate text-xs text-slate-500">{switching ? "Menguji model…" : `Tes API Key AI Chat · Model aktif: ${model?.name ?? session.model}`}</p>
          {notice && <p role="alert" className="w-full break-words text-xs text-red-300">{notice}</p>}
        </header>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="mx-auto max-w-3xl space-y-4">
            {!active.messages.length && (
              <div className="pt-16 text-center">
                <h2 className="text-2xl font-semibold">Halo, {session.userName}. Mau bahas apa?</h2>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {STARTERS.map((s) => <button key={s} className="ghost" onClick={() => setInput(s)}>{s.replace(/[:.] ?$/, "")}</button>)}
                </div>
              </div>
            )}
            {active.messages.map((m, i) => m.role === "user" ? (
              <div key={i} className="ml-auto flex w-fit max-w-[85%] flex-col items-end gap-2">
                {m.files?.map((f, n) => <AttachmentView key={n} file={f} />)}
                {m.content && <div className="whitespace-pre-wrap break-words rounded-2xl bg-blue-600/30 px-4 py-2">{m.content}</div>}
              </div>
            ) : (
              <div key={i} className="card">
                {m.content && <Markdown text={m.content} />}
                {!m.content && !m.error && <p className="animate-pulse text-slate-400">AI sedang berpikir…</p>}
                {m.error && <p className="mt-2 break-words text-sm text-red-300">{m.error}</p>}
                {!(busyId === active.id && i === last) && (
                  <div className="mt-3 flex gap-2">
                    {m.content && <CopyButton text={() => m.content} />}
                    {m.content && <button className="ghost" onClick={() => speak(m.content)}>🔊 Baca</button>}
                    {i === last && !busy && <button className="ghost" onClick={() => { if (withinLimit()) generate(active.id, active.messages.slice(0, -1)); }}>Regenerate</button>}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottom} />
          </div>
        </div>

        <div className="px-3">
          {(files.length > 0 || reading || listening) && (
            <div className="mx-auto mb-2 flex max-w-3xl flex-wrap gap-2 text-xs">
              {files.map((f, i) => (
                <button key={i} type="button" className="ghost max-w-full truncate" onClick={() => setFiles(files.filter((_, n) => n !== i))} aria-label={`Buang ${f.name}`}>
                  {f.note ? "⚠ " : "📎 "}{f.name} ✕
                </button>
              ))}
              {reading && <span className="animate-pulse text-slate-400">Membaca file…</span>}
              {listening && <button type="button" className="ghost animate-pulse" onClick={() => recognition.current?.stop()}>🎙 Mendengarkan… (stop)</button>}
              {files.some((f) => f.note) && <p className="w-full text-amber-300">File bertanda ⚠ tidak bisa dibaca AI.</p>}
            </div>
          )}
          <form className="mx-auto flex max-w-3xl items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <div className="relative">
              <button type="button" className="ghost !py-2.5 text-lg" onClick={() => setPlus(!plus)} aria-label="Tambah" aria-expanded={plus}>＋</button>
              <div className={`pop absolute bottom-14 left-0 z-10 w-52 space-y-1 rounded-2xl border border-white/10 bg-[#0d1224] p-2 shadow-xl ${plus ? "" : "hidden"}`}>
                <button type="button" className="pick" onClick={dictate}>🎙 Suara ke teks</button>
                {([["🖼 Gambar", "image/*", undefined], ["📷 Kamera", "image/*", "environment"], ["📄 Dokumen / file", undefined, undefined]] as const).map(([label, accept, capture]) => (
                  <label key={label} className="pick">{label}
                    <input type="file" className="sr-only" accept={accept} capture={capture} multiple={!capture} onChange={(e) => { attach(e.target.files); e.target.value = ""; }} />
                  </label>
                ))}
              </div>
            </div>
            <textarea className="input max-h-40 resize-none [field-sizing:content]" rows={1} value={input} onChange={(e) => setInput(e.target.value)}
              placeholder="Tulis pesan…" aria-label="Pesan"
              onKeyDown={(e) => {
                // Enter sends with a keyboard; on touch screens it adds a new line.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); }
              }} />
            {busy
              ? <button key="stop" type="button" className="btn" onClick={() => abort.current?.abort()}>Stop</button>
              : <button key="send" className="btn" disabled={(!input.trim() && !files.length) || switching || reading}>Kirim</button>}
          </form>
          <Footer />
        </div>
      </main>
      {profile && <Menu session={session} onClose={() => setProfile(false)} onLogout={() => { abort.current?.abort(); onLogout(); }} />}
    </div>
  );
}
