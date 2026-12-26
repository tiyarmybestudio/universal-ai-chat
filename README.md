# Universal AI Chat

Chat AI dengan API key sendiri (BYOK). Next.js + TypeScript + Tailwind.

## Jalankan

    npm install
    npm test
    npm run build
    npm start

Node 20.9 atau lebih baru.

## Deploy ke Vercel

Push ke GitHub, lalu Import di vercel.com. Tidak perlu environment variable. HTTPS otomatis.

## Struktur

- `lib/providers/` adapter per format API (OpenAI-compatible, Anthropic, Gemini)
- `lib/validate.ts` lima tahap pemeriksaan
- `app/api/` proxy tanpa penyimpanan
- `components/` halaman setup dan chat

Provider baru yang OpenAI-compatible: satu baris di `lib/providers/index.ts` dan satu di `names.ts`.

## Keamanan

- Key hanya di memori tab. Dikirim di header, tidak di URL, tidak disimpan, tidak dicatat.
- Riwayat chat dan nama disimpan di localStorage browser, tanpa enkripsi.
- XSS, ekstensi browser, dan perangkat terinfeksi tetap bisa membaca key. Memakai proxy tidak menghilangkan risiko ini, dan operator server dapat melihat key yang lewat.
- Proxy belum punya rate limit. Tambahkan (misalnya Vercel Firewall) sebelum dibuka untuk publik.
- CSP memakai `'unsafe-inline'` untuk script (kebutuhan Next.js tanpa nonce).

## Keterbatasan

- Filter model non-chat berdasarkan nama dan metadata. Model baru yang belum lolos tes ditandai "terdaftar" dan diuji saat dipilih.
- Model yang hanya mendukung Responses API milik OpenAI tidak didukung.
- Balasan lebih dari 60 detik dipotong (`maxDuration`).
- Hanya teks. Tidak ada unggah file atau gambar.
