import { useEffect, useRef, useState } from "react";
import { pdfjs, renderPage, type Attachment } from "../lib/files";

function Pdf({ data }: { data: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Merender PDF…");
  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | undefined;
    (async () => {
      const t = (await pdfjs()).getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) });
      task = t;
      const doc = await t.promise;
      box.current?.replaceChildren();
      for (let i = 1; i <= Math.min(doc.numPages, 10) && !cancelled; i++) {
        const canvas = await renderPage(await doc.getPage(i), 1000);
        canvas.className = "w-full rounded bg-white";
        if (!cancelled) box.current?.append(canvas);
      }
      setStatus(doc.numPages > 10 ? `Menampilkan 10 dari ${doc.numPages} halaman.` : "");
    })().catch(() => { if (!cancelled) setStatus("PDF tidak bisa dirender."); });
    return () => { cancelled = true; task?.destroy(); };
  }, [data]);
  return <div className="max-h-96 overflow-y-auto"><div ref={box} className="space-y-2" /><p className="text-xs text-slate-400">{status}</p></div>;
}

export default function AttachmentView({ file }: { file: Attachment }) {
  const [open, setOpen] = useState(false);
  const src = `data:${file.mime};base64,${file.data}`;
  if (file.data && file.mime.startsWith("image/")) return <img src={src} alt={file.name} className="max-h-72 max-w-full rounded-xl" />;
  if (file.data && file.mime.startsWith("audio/")) return <audio controls src={src} className="max-w-full" />;
  if (file.data) return <video controls src={src} className="max-h-72 max-w-full rounded-xl" />;
  return (
    <details className="w-full rounded-xl border border-white/10 bg-black/30 p-2 text-sm" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer break-all">📄 {file.name}</summary>
      {open && (
        <div className="mt-2">
          {file.pdf ? <Pdf data={file.pdf} />
            : file.text ? <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs">{file.text.slice(0, 20000)}</pre>
            : <p className="text-xs text-slate-400">{file.note ?? "Isi lampiran tidak disimpan setelah halaman dimuat ulang."}</p>}
        </div>
      )}
    </details>
  );
}
