"use client";
import { useEffect, useRef, useState } from "react";
import { api, storage, type Session } from "../lib/client";
import { sseData } from "../lib/sse";
import type { Message } from "../lib/types";
import Footer from "./Footer";
import Markdown, { CopyButton } from "./Markdown";

type Msg = Message & { error?: string };
type Conversation = { id: string; title: string; messages: Msg[] };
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
  const [filter, setFilter] = useState("");
  const [switching, setSwitching] = useState(false);
  const [notice, setNotice] = useState("");
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const active = chats.find((c) => c.id === activeId) ?? chats[0];
  const busy = !!busyId;
  const model = session.models.find((m) => m.id === session.model);

  useEffect(() => { if (!busy) storage.set(storeKey, chats); }, [chats, busy, storeKey]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [active.messages]);
  useEffect(() => () => abort.current?.abort(), []);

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
        messages: history.filter((m) => m.content).map(({ role, content }) => ({ role, content })),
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
    if (!text || busy) return;
    setInput("");
    if (!active.messages.length) update(active.id, (c) => ({ ...c, title: text.slice(0, 40) }));
    generate(active.id, [...active.messages, { role: "user", content: text }]);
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

  const q = filter.toLowerCase();
  const shown = session.models.filter((m) => m.id === session.model || `${m.id} ${m.name}`.toLowerCase().includes(q));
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
        <div className="space-y-2 border-t border-white/10 pt-3 text-sm">
          <p className="truncate font-medium">{session.userName}</p>
          <p className="text-xs text-slate-500">{session.providerName} · key ••••{session.key.slice(-4)}</p>
          <button className="ghost w-full" onClick={() => { abort.current?.abort(); onLogout(); }}>Hapus API Key & keluar</button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-white/10 p-2">
          <button className="ghost md:hidden" onClick={() => setMenu(true)} aria-label="Menu">☰</button>
          {session.models.length > 10 && (
            <input className="input !w-32 !py-1.5 !text-sm" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Cari model" aria-label="Cari model" />
          )}
          <select className="input !w-auto max-w-full flex-1 !py-1.5 !text-sm" value={session.model} disabled={busy || switching}
            onChange={(e) => pick(e.target.value)} aria-label="Model">
            {shown.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.id}) · {m.status}</option>)}
          </select>
          <p className="w-full truncate text-xs text-slate-500">{switching ? "Menguji model…" : `Model aktif: ${model?.name ?? session.model}`}</p>
          {notice && <p role="alert" className="w-full break-words text-xs text-red-300">{notice}</p>}
        </header>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="mx-auto max-w-3xl space-y-4">
            {!active.messages.length && <h2 className="pt-20 text-center text-2xl font-semibold">Halo, {session.userName}. Mau bahas apa?</h2>}
            {active.messages.map((m, i) => m.role === "user" ? (
              <div key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-blue-600/30 px-4 py-2">{m.content}</div>
            ) : (
              <div key={i} className="card">
                {m.content && <Markdown text={m.content} />}
                {!m.content && !m.error && <p className="animate-pulse text-slate-400">AI sedang berpikir…</p>}
                {m.error && <p className="mt-2 break-words text-sm text-red-300">{m.error}</p>}
                {!(busyId === active.id && i === last) && (
                  <div className="mt-3 flex gap-2">
                    {m.content && <CopyButton text={() => m.content} />}
                    {i === last && !busy && <button className="ghost" onClick={() => generate(active.id, active.messages.slice(0, -1))}>Regenerate</button>}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottom} />
          </div>
        </div>

        <div className="px-3">
          <form className="mx-auto flex max-w-3xl items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <textarea className="input max-h-40 resize-none [field-sizing:content]" rows={1} value={input} onChange={(e) => setInput(e.target.value)}
              placeholder="Tulis pesan…" aria-label="Pesan"
              onKeyDown={(e) => {
                // Enter sends with a keyboard; on touch screens it adds a new line.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); }
              }} />
            {busy
              ? <button key="stop" type="button" className="btn" onClick={() => abort.current?.abort()}>Stop</button>
              : <button key="send" className="btn" disabled={!input.trim() || switching}>Kirim</button>}
          </form>
          <Footer />
        </div>
      </main>
    </div>
  );
}
