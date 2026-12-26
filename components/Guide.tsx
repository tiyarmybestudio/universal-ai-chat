const PROVIDERS = [
  ["Google Gemini", "https://aistudio.google.com/apikey", "Masuk dengan akun Google, klik “Create API key”, lalu salin."],
  ["Groq", "https://console.groq.com/keys", "Daftar atau masuk, klik “Create API Key”, lalu salin. Key hanya tampil sekali."],
  ["OpenRouter", "https://openrouter.ai/settings/keys", "Daftar, buat key baru, salin. Di chat pilih model berakhiran “:free”."],
];

export default function Guide() {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-300">
      <p>API key adalah “kata sandi” untuk memakai AI dari sebuah provider. Ketiga layanan ini punya paket gratis dengan batas pemakaian yang bisa berubah.</p>
      <ul className="space-y-2">
        {PROVIDERS.map(([name, url, how]) => (
          <li key={name} className="rounded-xl border border-white/10 p-3">
            <a className="font-medium text-blue-400 underline" href={url} target="_blank" rel="noreferrer">Ambil API key {name} ↗</a>
            <p className="text-xs text-slate-400">{how}</p>
          </li>
        ))}
      </ul>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Buka salah satu link di atas dan buat API key.</li>
        <li>Kembali ke halaman awal website ini, tempel key di kolom API Key.</li>
        <li>Tekan <b>CEK API KEY</b> dan tunggu lima centang hijau.</li>
        <li>Isi nama, tekan <b>SIMPAN</b>.</li>
        <li>Tekan <b>TES API KEY &amp; MULAI CHAT</b>.</li>
      </ol>
      <p className="text-xs text-amber-300">Jangan bagikan API key ke siapa pun, termasuk lewat chat atau screenshot.</p>
    </div>
  );
}
