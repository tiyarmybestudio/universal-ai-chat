// Browser only: turns any picked file into something we can show and, when possible, send.
export type Attachment = {
  name: string;
  mime: string;
  data?: string; // base64 sent as binary (image, audio, video)
  text?: string; // extracted text sent inside the message
  images?: string[]; // scanned PDF pages as base64 JPEG
  pdf?: string; // base64 of the original, for on-screen rendering only
  note?: string; // why nothing is sent
};

export const MAX_BINARY = 3_000_000; // base64 chars; Vercel rejects request bodies above 4.5 MB
const MAX_TEXT = 100_000;

export const base64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function pdfjs() {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  return lib;
}

export async function renderPage(page: any, maxSide: number) {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: maxSide / Math.max(base.width, base.height) });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
  return canvas;
}

const jpeg = (c: HTMLCanvasElement) => c.toDataURL("image/jpeg", 0.82).split(",")[1];

async function image(file: File): Promise<Attachment> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error(`${file.name}: format gambar tidak bisa dibaca browser.`); });
  const scale = Math.min(1, 1568 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, bitmap.width * scale);
  c.height = Math.max(1, bitmap.height * scale);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  return { name: file.name, mime: "image/jpeg", data: jpeg(c) };
}

async function pdf(file: File, bytes: Uint8Array): Promise<Attachment> {
  const task = (await pdfjs()).getDocument({ data: bytes.slice() });
  const doc = await task.promise;
  let text = "";
  for (let i = 1; i <= doc.numPages && text.length < MAX_TEXT; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    text += content.items.map((x: any) => ("str" in x ? x.str + (x.hasEOL ? "\n" : " ") : "")).join("") + "\n";
  }
  const out: Attachment = { name: file.name, mime: "application/pdf", pdf: base64(bytes) };
  if (text.trim()) out.text = text.slice(0, MAX_TEXT);
  else {
    // Scanned PDF: send the first pages as pictures.
    out.images = [];
    for (let i = 1; i <= Math.min(doc.numPages, 4); i++) out.images.push(jpeg(await renderPage(await doc.getPage(i), 1200)));
  }
  await task.destroy();
  return out;
}

/** Minimal zip reader for Office/OpenDocument files, capped against zip bombs. */
export async function unzip(bytes: Uint8Array, wanted: RegExp) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("File zip rusak.");
  const files: [string, string][] = [];
  let at = view.getUint32(end + 16, true);
  let total = 0;
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), nameLen = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (!wanted.test(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    let data = bytes.slice(start, start + size);
    if (method === 8) {
      const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 10_000_000) throw new Error("Dokumen terlalu besar setelah diekstrak.");
        chunks.push(value);
      }
      data = new Uint8Array(await new Blob(chunks as BlobPart[]).arrayBuffer());
    }
    files.push([name, new TextDecoder().decode(data)]);
  }
  return files.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
}

/** XML of a docx/pptx/xlsx/odf part to plain text. */
export const xmlText = (xml: string) => xml
  .replace(/<\/(w:p|a:p|text:p|text:h|row|table:table-row)>/g, "\n")
  .replace(/<\/(w:tc|c|table:table-cell)>|<w:tab\/>/g, "\t")
  .replace(/<[^>]+>/g, "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

async function office(bytes: Uint8Array) {
  const parts = await unzip(bytes, /^(word\/document\.xml|ppt\/slides\/slide\d+\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml|content\.xml)$/);
  const shared = [...(parts.find(([n]) => n === "xl/sharedStrings.xml")?.[1] ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1]));
  return parts.filter(([n]) => n !== "xl/sharedStrings.xml").map(([name, xml]) => {
    // Spreadsheet cells of type "s" hold an index into the shared strings.
    if (name.startsWith("xl/")) xml = xml.replace(/(<c [^>]*t="s"[^>]*><v>)(\d+)(<\/v>)/g,
      (_, a, i, b) => a + (shared[+i] ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;") + b);
    return xmlText(xml);
  }).join("\n").trim();
}

export async function prepare(file: File): Promise<Attachment> {
  if (file.size > 15_000_000) throw new Error(`${file.name}: maksimal 15 MB.`);
  const mime = file.type || "application/octet-stream";
  if (mime.startsWith("image/")) return image(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (mime === "application/pdf" || /\.pdf$/i.test(file.name)) return pdf(file, bytes);
  if (/\.(docx|xlsx|pptx|odt|ods|odp)$/i.test(file.name)) {
    const text = await office(bytes);
    return { name: file.name, mime, text: text.slice(0, MAX_TEXT) || "(dokumen tanpa teks)" };
  }
  if (/^(audio|video)\//.test(mime)) {
    const data = base64(bytes);
    if (data.length > MAX_BINARY) throw new Error(`${file.name}: audio/video maksimal sekitar 2 MB.`);
    return { name: file.name, mime, data };
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!text.includes("\0")) return { name: file.name, mime, text: text.slice(0, MAX_TEXT) };
  } catch { /* binary */ }
  return { name: file.name, mime, note: "Format biner: isinya tidak bisa dibaca atau dikirim ke AI." };
}
