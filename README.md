# AI Voice Lecturer Personal

Studio produksi materi pembelajaran pribadi. Halaman utama menggunakan database SQLite dan penyimpanan file lokal di server Codespaces; API key hanya dibaca oleh server. Tidak ada registrasi publik atau multi-user.

## Menjalankan

```bash
npm install
cp .env.example .env.local
# Isi APP_ACCESS_PASSWORD dan API key layanan yang akan dipakai di .env.local
npm run dev
```

Buka aplikasi melalui port 3000 Codespaces atau `http://localhost:3000`. Halaman `/` membuka studio persisten di `/online`. Mode browser lama tetap tersedia di `/local`; data mode tersebut berada di IndexedDB browser dan tidak dimigrasikan otomatis ke SQLite.

Untuk Codespaces atau akses dari jaringan, `APP_ACCESS_PASSWORD` wajib diisi sebelum membuka aplikasi. Di localhost login dilewati. Tanpa password, akses non-local ditolak dan API mengembalikan status belum dikonfigurasi. Session memakai cookie HTTP-only.

## Alur Studio

- Dashboard, proyek video, pustaka audio, profil suara, avatar, dan pengaturan layanan.
- Impor PPTX/PDF membuat proyek SQLite dan slide terpisah sesuai urutan. PPTX membaca speaker notes. PDF scan tidak mendapat OCR dan akan ditandai bila tidak berisi teks.
- Naskah AI memakai OpenAI Responses API. Pilihan gaya dan panjang tersedia, hasil dapat diedit dan disimpan.
- Profil suara dibuat melalui rekaman mikrofon atau upload file, persetujuan pemilik suara, dan ElevenLabs Instant Voice Cloning. `voice_id` asli disimpan; tidak ada ID contoh.
- MP3 dibuat lewat ElevenLabs TTS, file panjang dibagi menjadi bagian dan digabung, lalu disimpan ke pustaka audio dan disk lokal.
- Presentasi dapat diberi naskah dan audio per slide. HeyGen Studio menerima satu scene avatar untuk setiap audio slide dan menggabungkannya ke satu video. Render dipantau dengan polling API; URL MP4 disimpan dan diunduh ke storage lokal saat tersedia.
- Proyek, slide, profil suara, file audio/video/dokumen, dan proses provider disimpan di SQLite.

## Environment

Salin `.env.example` ke `.env.local`. Variabel yang tersedia:

| Variabel | Kegunaan |
| --- | --- |
| `APP_ACCESS_PASSWORD` | Password studio untuk akses jaringan/Codespaces |
| `OPENAI_API_KEY` | AI Script Writer (Responses API) |
| `OPENAI_MODEL` | Model Responses, default `gpt-4.1-mini` |
| `ELEVENLABS_API_KEY` | Voice cloning, daftar/hapus voice, dan TTS MP3 |
| `HEYGEN_API_KEY` | Daftar avatar/voice, upload audio, dan render video v3 |
| `DATABASE_URL` | SQLite, default `file:.data/ai-voice-lecturer.db` |
| `FILE_STORAGE_DIR` | Folder file lokal, default `.data/files` |

Nilai API key tidak pernah ditampilkan di UI atau memakai awalan `NEXT_PUBLIC_`. Setelah mengubah `.env.local`, restart server. `.env.local`, `.data/`, dan file database dikecualikan dari Git. Buat backup `.data` bila ingin memindahkan studio ke mesin lain.

## Pemeriksaan

```bash
npm run typecheck
npm run lint
npm run build
npm run dev
# Di terminal kedua:
npm run smoke
```

Smoke test lokal memeriksa IndexedDB dan backup ZIP. Smoke test HTTP memeriksa CRUD SQLite, import/parse PPTX serta PDF, urutan slide dan speaker notes, deteksi PDF scan, upload/unduh dan signature file, serta respons konfigurasi saat API key tidak tersedia. Pengujian pembuatan nyata OpenAI, ElevenLabs, dan HeyGen memerlukan API key aktif, kuota, dan akses akun; jangan gunakan smoke test untuk membelanjakan kredit provider.

## Batas dan perilaku layanan

- Maksimum file presentasi 60 MB. Upload aset dibatasi berdasarkan kategori. PDF berbasis gambar perlu OCR eksternal; OCR belum disediakan.
- ElevenLabs atau HeyGen tidak menghasilkan hasil lokal palsu. Tanpa key, route mengembalikan pesan konfigurasi yang eksplisit.
- HeyGen Studio mendukung 1–50 scene per render. Setiap slide memakai audio MP3 ElevenLabs yang diunggah sebagai asset HeyGen; status `completed` dan URL video hanya berasal dari respons provider.
- Voice clone yang memerlukan verifikasi disimpan dengan status `verification_required` dan tidak bisa dipakai untuk TTS sebelum statusnya siap.
- Mode browser lama di `/local` sengaja tetap terpisah dan memakai IndexedDB/Web Speech/MediaRecorder browser. Data itu tidak sama dengan proyek SQLite studio utama.
