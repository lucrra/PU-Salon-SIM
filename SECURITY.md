# Kebijakan & Catatan Keamanan

Dokumen ini menjelaskan kontrol keamanan yang diterapkan pada **PU Salon & Barbershop ERP SIM**, batasannya, serta langkah yang wajib dilakukan sebelum dipakai dengan data pelanggan nyata.

---

## 1. Hasil audit singkat

- **API key / secret:** tidak ditemukan API key, private key, token, atau kredensial lain yang ter-hardcode di source maupun riwayat git.
- **Arsitektur:** frontend React (offline-first via `localStorage`) + Cloudflare Worker dengan database D1 untuk sinkronisasi state. Endpoint `/api/*` dilindungi bearer token bertanda tangan (lihat 2.5).
- **Risiko utama:** data pelanggan (nama, nomor HP, alamat, tanggal lahir, catatan) disimpan plaintext dan disinkronkan ke D1; sesi login sebelumnya persisten tanpa batas waktu.

---

## 2. Kontrol yang sudah diterapkan

### 2.1 Manajemen secret

- `.gitignore` mengabaikan `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.keystore`, dan folder `secrets/`.
- `.env.example` hanya berisi placeholder. **Hanya variabel `VITE_*` yang boleh ada di frontend**, karena semuanya ikut ter-bundle ke JavaScript publik.
- `npm run security:check` memindai source untuk pola API key (AWS, Google, Stripe, OpenAI, GitHub, Slack, private key, URL database) dan memastikan tidak ada file `.env` yang ter-track git.

> Secret sungguhan (payment gateway, WhatsApp API, database) harus disimpan di backend/serverless function dan diakses melalui endpoint API, bukan di bundle frontend.

### 2.2 Sesi & autentikasi

- Status login, role, staf aktif, dan profil sesi disimpan di **`sessionStorage`**, bukan `localStorage`. Sesi hilang saat tab/browser ditutup.
- **Auto-logout setelah 30 menit tanpa aktivitas** (mouse, keyboard, sentuhan, scroll).
- Token JWT palsu yang sebelumnya disimpan di browser sudah dihapus.
- Kunci sesi lama di `localStorage` dibersihkan otomatis saat aplikasi dimuat.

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

- `POST /api/auth/login` menukar kredensial demo dengan **bearer token HMAC-SHA256** (masa berlaku 12 jam) yang ditandatangani `AUTH_SECRET` milik server.
- **Semua endpoint `/api/*` wajib token**, kecuali `/api/health` dan `/api/auth/login`. Tanpa token yang valid, `/api/state` mengembalikan **401 Unauthorized**.
- `POST /api/state/bulk` dan `POST /api/state/reset` hanya untuk **Owner/Admin**; role Staf mendapat **403 Forbidden**.
- Token disimpan di `sessionStorage` dan dihapus saat logout/auto-logout. Frontend tetap bisa dipakai offline (tanpa worker) memakai `localStorage`.
- `role` dan `activeStaffId` **tidak** disinkronkan ke D1 karena bersifat sesi perangkat, sehingga sesi staf tidak menimpa role pengguna lain.
- Set secret dengan `npx wrangler secret put AUTH_SECRET` (nilai acak panjang, mis. `openssl rand -hex 32`). Jangan pernah menaruhnya di `wrangler.jsonc`, `.env` yang ter-commit, atau frontend.

---

## 3. Batasan penting

- **Masking di sisi klien bukan batas keamanan.** Pengguna yang membuka DevTools tetap dapat membaca `localStorage`/state dan data D1 yang diterima. Masking hanya mencegah PII terlihat sekilas di layar.
- **Akun demo bersifat publik** (`owner/admin/staff@pusalon.co.id` / `demo123`). Siapa pun yang tahu kredensial ini dapat memperoleh token dan membaca data D1. Jangan gunakan kredensial ini untuk data nyata.
- **Token bearer disimpan di `sessionStorage`** sehingga rentan jika terjadi XSS; CSP ketat membantu tetapi bukan jaminan. Auth produksi harus memakai cookie `HttpOnly`.
- Data pelanggan masih disimpan plaintext di perangkat dan di D1. Siapa pun yang memiliki akses ke browser/profil pengguna atau database dapat membacanya.
- Belum ada audit log akses PII, enkripsi at-rest, atau persetujuan (consent) pelanggan.

---

## 4. Checklist sebelum produksi

1. Pindahkan seluruh data ke backend dengan autentikasi server-side (cookie `HttpOnly`, `Secure`, `SameSite`) dan otorisasi per-role.
2. Terapkan enkripsi at-rest untuk kolom PII dan enkripsi in-transit (HTTPS wajib).
3. Tambahkan audit log setiap kali PII dilihat, diubah, atau diekspor.
4. Terapkan field-level access control: staf hanya melihat field yang diperlukan untuk tugasnya.
5. Tambahkan persetujuan pelanggan (consent) dan mekanisme hapus data (right to erasure).
6. Rotasi kredensial demo, aktifkan MFA untuk Owner/Admin, dan terapkan password policy.
7. Jalankan `npm audit`, `npm run security:check`, dan secret scanning (mis. gitleaks) di CI.
8. Tinjau ulang CSP setelah menambahkan layanan eksternal baru.
9. Set `AUTH_SECRET` di Cloudflare Worker (`wrangler secret put AUTH_SECRET`) dan rotasi berkala; jangan pernah commit nilainya.

---

## 5. Melaporkan masalah keamanan

Jangan membuka issue publik untuk temuan sensitif. Hubungi pemilik repositori secara privat dan sertakan langkah reproduksi, dampak, serta saran perbaikan.
