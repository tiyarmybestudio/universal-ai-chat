import { useState } from "react";
import type { Model } from "../lib/types";

export default function ModelPicker({ models, active, disabled, onPick }: { models: Model[]; active: string; disabled: boolean; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const current = models.find((m) => m.id === active);
  const shown = models.filter((m) => `${m.id} ${m.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <button type="button" className="ghost flex min-w-0 flex-1 items-center gap-2" disabled={disabled} onClick={() => { setQ(""); setOpen(true); }} aria-label="Pilih model">
        <span className="size-2 shrink-0 rounded-full bg-green-500" />
        <span className="truncate">{current?.name ?? active}</span><span className="ml-auto">▾</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 sm:items-center" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Daftar model" className="pop flex max-h-[80dvh] w-full max-w-lg flex-col gap-3 rounded-t-3xl border border-white/10 bg-[#0d1224] p-4 sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Pilih model ({models.length})</h2>
              <button type="button" className="ghost" onClick={() => setOpen(false)} aria-label="Tutup">✕</button>
            </div>
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari model…" aria-label="Cari model" />
            <div className="space-y-2 overflow-y-auto">
              {shown.map((m) => (
                <button type="button" key={m.id} onClick={() => { setOpen(false); onPick(m.id); }}
                  className={`block w-full rounded-2xl border p-3 text-left transition ${m.id === active ? "border-violet-500 bg-violet-500/15" : "border-white/10 hover:bg-white/5"}`}>
                  <span className="block font-medium">{m.name}</span>
                  <span className="block break-all text-xs text-slate-500">{m.id}</span>
                  <span className={`mt-1 inline-block rounded-full px-2 text-[10px] ${m.status === "terverifikasi" ? "bg-green-500/15 text-green-400" : "bg-white/10 text-slate-400"}`}>{m.status}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
