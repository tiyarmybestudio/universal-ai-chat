import { useState } from "react";
import { clock, type Session } from "../lib/client";
import { LIMITS } from "../lib/limits";
import Guide from "./Guide";

const REPORT = "mailto:tiyarmybestudio@gmail.com?subject=" + encodeURIComponent("Laporan Tes API Key AI Chat")
  + "&body=" + encodeURIComponent("Jelaskan masalahnya (JANGAN sertakan API key):\n");

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <details className="rounded-xl border border-white/10 p-3 text-sm">
    <summary className="cursor-pointer font-medium">{title}</summary>
    <div className="mt-2 space-y-2 text-slate-400">{children}</div>
  </details>
);

export default function Menu({ session, onClose, onLogout }: { session: Session; onClose: () => void; onLogout: () => void }) {
  const [show, setShow] = useState(false);
  return (
    <div className="fixed inset-0 z-30 bg-black/60" onClick={onClose}>
      <aside role="dialog" aria-label="Menu" className="pop ml-auto flex h-full w-80 max-w-[90vw] flex-col gap-3 overflow-y-auto border-l border-white/10 bg-[#0b0f1e] p-4" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ghost self-end" onClick={onClose} aria-label="Tutup menu">✕</button>
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-lg font-bold">{session.userName[0].toUpperCase()}</span>
          <p className="min-w-0 break-words font-semibold">{session.userName}</p>
        </div>
        <div className="rounded-xl border border-white/10 p-3 text-sm">
          <p className="text-xs text-slate-500">API Key</p>
          <p className="break-all font-mono">{show ? session.key : `${session.key.slice(0, 4)}••••••••${session.key.slice(-4)}`}</p>
          <button type="button" className="ghost my-1" onClick={() => setShow(!show)}>{show ? "Sembunyikan" : "Tampilkan"}</button>
          <p className="text-xs text-slate-500">Asal key</p>
          <p>{session.providerName}</p>
          <p className="break-all text-xs text-slate-500">{session.baseUrl}</p>
          <p className="mt-2 text-xs text-amber-300">Sesi berakhir: {clock(session.endsAt)}</p>
        </div>
        <Section title="Cara penggunaan">
          <p>Tulis pesan lalu tekan Kirim. Tombol + untuk suara, foto, gambar, dan dokumen. Tombol nama model untuk ganti model.</p>
          <Guide />
        </Section>
        <Section title="Kebijakan layanan">
          <p>Layanan ini untuk pemakaian sementara: nugas, teman ngobrol, tes API key, atau proyek singkat.</p>
          <p>API key hanya di memori tab. Pesan dan lampiran diteruskan lewat proxy website ke provider AI Anda, dan tunduk pada kebijakan provider tersebut.</p>
          <p>Riwayat chat dan nama disimpan di browser perangkat ini. Server memakai IP dan ID perangkat acak untuk membatasi request, dan ID acak itu untuk menghitung jumlah pengguna.</p>
          <p>Fitur suara memakai pengenalan suara bawaan browser, yang dapat mengirim audio ke penyedia browser.</p>
          <p>Jawaban AI bisa salah. Periksa ulang sebelum dipakai.</p>
        </Section>
        <Section title="Peraturan">
          <ul className="list-disc pl-4">
            <li>Gunakan hanya API key milik Anda atau yang Anda diizinkan pakai.</li>
            <li>Dilarang untuk konten melanggar hukum, penipuan, atau merugikan orang lain.</li>
            <li>Jangan kirim data pribadi sensitif.</li>
            <li>Dilarang membanjiri server dengan request otomatis.</li>
            <li>Batas: {LIMITS.messagesPerHour} pesan per jam per perangkat, {LIMITS.sessionHours} jam per API key tiap {LIMITS.windowHours} jam.</li>
          </ul>
        </Section>
        <a className="ghost text-center" href={REPORT}>🐞 Report bug / lapor</a>
        <button type="button" className="ghost text-red-300" onClick={onLogout}>Hapus API Key & keluar</button>
      </aside>
    </div>
  );
}
