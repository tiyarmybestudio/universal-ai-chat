import { useRef, type ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

export function CopyButton({ text, label = "Salin" }: { text: () => string; label?: string }) {
  return (
    <button type="button" className="ghost" onClick={(e) => {
      const b = e.currentTarget;
      navigator.clipboard.writeText(text()).then(() => (b.textContent = "Tersalin"), () => (b.textContent = "Gagal"));
      setTimeout(() => (b.textContent = label), 1500);
    }}>{label}</button>
  );
}

function Pre({ children }: ComponentProps<"pre">) {
  const ref = useRef<HTMLPreElement>(null);
  return (
    <div>
      <div className="flex justify-end rounded-t-xl bg-white/5 p-1"><CopyButton label="Salin kode" text={() => ref.current?.innerText ?? ""} /></div>
      <pre ref={ref}>{children}</pre>
    </div>
  );
}

// react-markdown ignores raw HTML, so model output cannot inject script.
export default function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}
        components={{ pre: Pre, a: (p) => <a href={p.href} target="_blank" rel="noreferrer">{p.children}</a> }}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
