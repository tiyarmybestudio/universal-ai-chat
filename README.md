# Tes API Key AI Chat

Chat AI dengan API key sendiri (BYOK). Next.js + TypeScript + Tailwind.

## Jalankan

    npm install
    npm test
    npm run build
    npm start

Node 20.9 atau lebih baru.

## Deploy ke Vercel

Push ke GitHub, lalu Import di vercel.com. HTTPS otomatis.

Penghitung pengguna butuh Upstash Redis: project Vercel, tab Storage, tambah Upstash Redis, hubungkan, lalu Redeploy. Tanpa itu penghitung disembunyikan.

Batas pemakaian ada di `lib/limits.ts`. Batas per key disimpan di browser, jadi bisa dilewati dengan menghapus data situs.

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
- Rate limit proxy berlaku per instance server. Untuk batas keras, tambahkan aturan Vercel Firewall.
- CSP memakai `'unsafe-inline'` untuk script (kebutuhan Next.js tanpa nonce).

## Keterbatasan

- Filter model non-chat berdasarkan nama dan metadata. Model baru yang belum lolos tes ditandai "terdaftar" dan diuji saat dipilih.
- Model yang hanya mendukung Responses API milik OpenAI tidak didukung.
- Balasan lebih dari 60 detik dipotong (`maxDuration`).
- Gambar butuh model yang mendukung vision. Audio/video hanya dikirim ke Gemini. File biner lain hanya ditampilkan namanya.
