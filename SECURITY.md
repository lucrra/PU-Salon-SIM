# Kebijakan & Catatan Keamanan

Dokumen ini menjelaskan kontrol keamanan yang diterapkan pada **PU Salon & Barbershop ERP SIM**, batasannya, serta langkah yang wajib dilakukan sebelum dipakai dengan data pelanggan nyata.

---

## 1. Hasil audit singkat

- **API key / secret:** tidak ditemukan API key, private key, token, atau kredensial lain yang ter-hardcode di source maupun riwayat git.
- **Arsitektur:** frontend React + Cloudflare Worker/D1. Kredensial, role, dan status akun divalidasi di server.
- **Risiko utama tersisa:** data pelanggan di D1 masih plaintext; penyimpanan lokal dan XSS tetap perlu ditangani sebelum produksi.

---

## 2. Kontrol yang sudah diterapkan

### 2.1 Manajemen secret

- `.gitignore` mengabaikan `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.keystore`, dan folder `secrets/`.
- `.env.example` hanya berisi placeholder. **Hanya variabel `VITE_*` yang boleh ada di frontend**, karena semuanya ikut ter-bundle ke JavaScript publik.
- `npm run security:check` memindai source untuk pola API key (AWS, Google, Stripe, OpenAI, GitHub, Slack, private key, URL database) dan memastikan tidak ada file `.env` yang ter-track git.

> Secret sungguhan (payment gateway, WhatsApp API, database) harus disimpan di backend/serverless function dan diakses melalui endpoint API, bukan di bundle frontend.

### 2.2 Sesi & autentikasi

- Akun disimpan di tabel D1 `auth_users`; password di-hash memakai PBKDF2-HMAC-SHA256, salt acak per akun, dan 310.000 iterasi.
- Kredensial demo publik hanya mengaktifkan state simulasi frontend dan tidak diterima oleh `POST /api/auth/login`. Semua modul demo memakai fixture fiktif yang hanya berada di memori browser; tidak ada penyimpanan lokal, sinkronisasi D1, atau sesi server.
- Akun Owner pertama dibuat melalui bootstrap administratif satu kali yang memerlukan `BOOTSTRAP_SECRET`; secret tidak ditampilkan pada halaman publik.
- Sesi adalah token HMAC-SHA256 berumur 30 menit di cookie `HttpOnly`, `Secure`, `SameSite=Strict`, bukan token yang dapat dibaca JavaScript.
- Setiap request memvalidasi status akun dan versi token ke D1. Menonaktifkan akun atau mengubah password membatalkan sesi sebelumnya.
- Login gagal dibatasi per email; lima kegagalan mengunci akun selama 15 menit.
- Frontend memvalidasi sesi melalui `/api/auth/me`; data role di browser tidak dipercaya sebagai otoritas.
- Owner dapat membuat akun Admin/Staf, menonaktifkannya, mengubah password sendiri, dan melihat audit log D1. Password minimum 12 karakter.

### 2.3 Data sensitif pelanggan (PII)

- **Mode Privasi aktif secara default.** Nomor HP, alamat, dan tanggal lahir disamarkan di CRM, Kasir (POS), dan Booking.
- Tombol **Tampilkan Data** hanya tersedia untuk **Owner/Admin**. Staf melihat data tersamarkan dan tidak dapat mematikannya.
- Mode Privasi otomatis aktif kembali saat login, logout, atau berganti ke role staf.
- Ekspor CSV (Keuangan & SCM) menetralkan **formula injection** (`=`, `+`, `-`, `@`) agar tidak dieksekusi saat dibuka di Excel/Google Sheets.
- Tautan eksternal memakai `rel="noopener noreferrer"`.

### 2.4 Header keamanan (Vercel)

`vercel.json` mengirim header berikut untuk semua rute:

- `Content-Security-Policy` (script hanya dari origin sendiri, frame dilarang, object dilarang).
- `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options: DENY`.
- `Referrer-Policy: no-referrer`, `Permissions-Policy` (kamera/mikrofon/lokasi/payment dimatikan).
- `Cross-Origin-Opener-Policy`, `X-Permitted-Cross-Domain-Policies`.

### 2.5 API D1 (Cloudflare Worker)

- `POST /api/auth/login` hanya menerima akun yang tersimpan di D1; kredensial demo frontend tidak menghasilkan sesi atau melewati endpoint tersebut.
- Semua endpoint data memerlukan sesi cookie yang valid. `/api/health`, `/api/auth/status`, bootstrap awal, login, dan logout adalah endpoint publik dengan fungsi terbatas.
- RBAC ditegakkan di Worker: Owner/Admin dapat mengelola operasi yang diizinkan; hanya Owner dapat reset database atau mengelola akun; Staf hanya dapat membaca jadwal miliknya tanpa nomor telepon/catatan pelanggan dan mengubah status booking miliknya.
- Finance hanya dapat dibaca/ditulis Owner. Operasi POS dan stok hanya Owner/Admin.
- Audit log login, bootstrap, pembuatan akun, perubahan status, reset, dan perubahan password disimpan di D1.
- Jalankan migration `0003_server_auth.sql` atau biarkan Worker membuat tabel saat startup.
- Set secret server dengan `npx wrangler secret put AUTH_SECRET` dan `npx wrangler secret put BOOTSTRAP_SECRET`. Gunakan nilai acak minimal 32 byte; jangan taruh di `wrangler.jsonc`, `.env` ter-commit, atau frontend.
- Setelah Owner pertama berhasil dibuat, hapus secret bootstrap dengan `npx wrangler secret delete BOOTSTRAP_SECRET`.

---

## 3. Batasan penting

- **Masking di sisi klien bukan batas keamanan.** Pengguna yang membuka DevTools tetap dapat membaca `localStorage`/state dan data D1 yang diterima. Masking hanya mencegah PII terlihat sekilas di layar.
- Data pelanggan masih disimpan plaintext di perangkat dan di D1. Siapa pun yang memiliki akses ke browser/profil pengguna atau database dapat membacanya.
- Cookie mengurangi paparan token ke JavaScript, tetapi tidak menghilangkan risiko XSS/CSRF. CSP dan validasi origin tetap perlu ditinjau.
- Belum ada enkripsi at-rest untuk PII, audit akses PII, atau persetujuan (consent) pelanggan.
- Data legacy di `localStorage` tidak menjadi sumber otoritas untuk login. Login Staf menghapus cache data manajerial dari state browser; data server tetap otoritatif.

---

## 4. Checklist sebelum produksi

1. Terapkan enkripsi at-rest untuk kolom PII dan HTTPS wajib.
2. Tambahkan audit log setiap kali PII dilihat, diubah, atau diekspor.
3. Terapkan persetujuan pelanggan (consent) dan mekanisme hapus data (right to erasure).
4. Aktifkan MFA untuk Owner/Admin dan evaluasi rate limit login berbasis IP.
5. Jalankan `npm audit`, `npm run security:check`, dan secret scanning di CI.
6. Tinjau CSP setelah menambahkan layanan eksternal.
7. Rotasi `AUTH_SECRET` berkala; rotasi membatalkan semua sesi aktif.

---

## 5. Melaporkan masalah keamanan

Jangan membuka issue publik untuk temuan sensitif. Hubungi pemilik repositori secara privat dan sertakan langkah reproduksi, dampak, serta saran perbaikan.
