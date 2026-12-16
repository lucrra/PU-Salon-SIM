# PU Salon & Barbershop - Enterprise ERP SIM

Sistem Informasi Manajemen Enterprise Resource Planning (ERP) modern, responsif, dan terintegrasi untuk **PU Salon & Barbershop**. Dirancang khusus untuk mengelola operasional harian salon kecantikan dan barbershop secara menyeluruh, mulai dari reservasi pelanggan, kasir Point of Sales (POS), pelacakan inventaris berstandar FIFO, loyalitas CRM, manajemen keuangan & laba rugi, hingga pengadaan supplier, **Supply Chain Management (SCM) multi-gudang**, dan pembagian hak akses (RBAC).

---

## 💈 Profil Bisnis & Jam Operasional

- **Nama Usaha**: PU Salon & Barbershop
- **Jenis Usaha**: Salon Kecantikan & Barbershop Premium
- **Lokasi**: Jl. Maera Sari No.11, Banjarsari, Kec. Tembalang, Kota Semarang, Jawa Tengah 50275
- **Tim Staf (3 Orang)**:
  1. **Budi Santoso** - Senior Barber (Gentlemen Cut, Fade, Beard Sculpting & Hot Towel)
  2. **Siti Rahmawati** - Senior Hair Stylist & Colorist (Balayage, Creambath Tradisional, Hair Spa & Blow)
  3. **Rian Pratama** - All-Round Stylist & Barber (Modern Cuts, Scalp Therapy & Reflexology)
- **Jam Operasional**:
  - **Senin**: 11:00 – 16:00 WIB (Last Order: 15:00)
  - **Selasa – Minggu**: 11:00 – 21:00 WIB (Last Order: 20:00)
- **Metode Pembayaran**: Tunai (Cash) & QRIS Statis/Dinamis
- **Target Pengunjung**: ~30 Pelanggan / Hari

---

## 🚀 10 Modul Utama ERP

### 1. Dashboard Utama & Real-Time Analytics
- Kartu KPI Pendapatan Harian, Mingguan, dan Bulanan.
- Target meter pengunjung harian (real-time progress terhadap target 30 pelanggan/hari).
- Grafik batang interaktif tren pendapatan 7 hari terakhir.
- Ringkasan janji temu hari ini, performa 3 staf utama, dan indikator peringatan stok menipis (*low-stock alerts*).

### 2. Booking & Appointment Management
- Pencatatan reservasi pelanggan baik secara **Online Booking** maupun **Walk-in**.
- Tampilan ganda: **Daftar Tabel (List View)** dan **Jadwal Kalender Multi-Kolom per Staf (Calendar View)**.
- Validasi ketat anti-*double booking* / anti-bentrok jam pada staf yang sama.
- Penegakan jam operasional otomatis (Senin max 16:00, Sel-Min max 21:00, batas last order 20:00).
- Siklus status: `Pending` $\rightarrow$ `Confirmed` $\rightarrow$ `In Progress` $\rightarrow$ `Completed` $\rightarrow$ `Cancelled`.
- **Integrasi 1-Klik**: Konversi langsung janji temu yang selesai/sedang berlangsung ke keranjang Kasir POS.

### 3. Point of Sales (POS) Kasir
- Katalog interaktif jasa salon & produk ritel dengan pencarian cepat dan tab kategori.
- Kalkulasi otomatis subtotal, diskon kustom, dan total bayar.
- **Deteksi Otomatis Promo Ulang Tahun**: Jika pelanggan yang dipilih berulang tahun bulan/hari ini, sistem otomatis memberikan opsi diskon 15%.
- Diskon otomatis membership tier (Gold 10%, Silver 5%).
- **Pembayaran Tunai**: Input nominal bayar, tombol uang pas/pecahan cepat, dan hitung kembalian otomatis.
- **Pembayaran QRIS**: Tampilan kode QR interaktif standar nasional dengan simulasi verifikasi instan.
- **Struk Digital Elegan**: Desain thermal 80mm siap cetak (*Print/PDF*) atau salin teks nota siap kirim ke WhatsApp pelanggan.

### 4. Manajemen Inventaris & Pelacakan FIFO
- Pengelolaan barang terpisah antara **Produk Ritel** (dijual ke konsumen) dan **Bahan Treatment** (dipakai saat perawatan).
- **Pengurangan Stok Otomatis**: Penjualan produk ritel dan pemakaian formula material saat treatment otomatis memotong stok gudang.
- **Sistem Antrean Batch FIFO**: Menggunakan stok dari batch terlama terlebih dahulu (First-In, First-Out) lengkap dengan tanggal kedaluwarsa dan nomor batch.
- Indikator peringatan jika stok berada di bawah batas minimum (*Min Stock*).
- Riwayat pergerakan stok lengkap (*Audit Trail*) untuk setiap stok masuk dan keluar.

### 5. Customer Relationship Management (CRM)
- Database pelanggan lengkap: Nama, No. WhatsApp, Alamat, Tanggal Lahir, Tier Member, Catatan Gaya Rambut/Alergi.
- Histori treatment & total pengeluaran kumulatif pelanggan.
- Pelacak frekuensi kunjungan.
- Notifikasi pelanggan yang berulang tahun pada bulan berjalan.

### 6. Manajemen Keuangan & Laba Rugi (P&L)
- Jurnal kas otomatis terhubung dari transaksi POS (pemasukan) dan penerimaan PO (pengeluaran).
- Pencatatan manual beban operasional (Listrik PLN, Air, Wi-Fi Biznet, Sewa Tempat, Gaji Staf).
- Rangkuman Laba Bersih (*Net Profit*) dan Margin Keuntungan.
- Grafik rincian beban pengeluaran berdasarkan kategori.
- Fitur **Ekspor Laporan ke Format CSV** siap olah di Excel/Spreadsheet.

### 7. Supplier & Pengadaan Barang (Procurement)
- Direktori pemasok resmi perlengkapan salon kecantikan & barbershop.
- Penerbitan formulir **Purchase Order (PO)** multi-item.
- Siklus PO: `Draft` $\rightarrow$ `Ordered` $\rightarrow$ `Received`.
- **Otomasi Terintegrasi**: Begitu barang PO ditandai "Diterima", sistem secara otomatis menambah stok produk, membuat batch FIFO baru, mencatat mutasi stok masuk, dan membukukan pengeluaran di jurnal keuangan.

### 8. Supply Chain Management (SCM) & Multi-Gudang
- **Master Pemasok**: kode pemasok, kategori, PIC, termin pembayaran (COD/NET 14/30/45/60), lead time, rating, serta performa (total PO, nilai belanja, dan persentase ketepatan waktu).
- **Alur Pengadaan Berjenjang**: Permintaan Pembelian (PR) per departemen → approval → konversi otomatis menjadi Purchase Order dengan estimasi biaya.
- **Multi-Gudang**: Gudang Utama, Gudang Barbershop, dan Gudang Retail & Display lengkap dengan kapasitas, jumlah SKU, dan nilai stok masing-masing.
- **Transfer Stok Antar Gudang** dengan validasi ketersediaan stok asal dan pencatatan mutasi keluar-masuk.
- **Stock Opname**: pencocokan stok sistem vs stok fisik, perhitungan selisih otomatis, alasan penyesuaian, dan audit trail.
- **Goods Receipt (GR)**: dokumen penerimaan barang otomatis saat PO diterima, termasuk gudang penerima dan kondisi barang.
- **Rekomendasi Pengadaan Ulang**: daftar produk di bawah minimum stok beserta saran kuantitas dan estimasi biaya.
- **KPI SCM**: nilai persediaan, stok kritis, PO aktif, dan PR menunggu approval.

### 9. Price List & Katalog Harga
- **Katalog Harga Resmi**: 10 kategori layanan (Hair Cut, Creambath & Vit, Hairmask Keratin, Semir Hitam, Semir Warna, Semir Toning, Perming, Smoothing, Cuci Blow & Catok, Rias Wajah) sesuai poster resmi salon.
- **Varian Harga Detail**: pembedaan harga berdasarkan gender (Male/Female) dan panjang rambut (Pendek/Tanggung/Panjang), termasuk detail layanan (cuci + vit, blow, massage).
- **Pencarian & Filter Kategori** dengan chip cepat untuk menemukan layanan.
- **Cetak / Print Friendly**: tata letak kartu harga siap cetak tanpa elemen navigasi.
- **Salin Teks WhatsApp** & **Ekspor CSV** untuk kebutuhan promosi dan administrasi.
- **Ringkasan Katalog**: jumlah kategori, jumlah varian harga, dan rentang harga layanan.

### 10. Manajemen Tim & Hak Akses (RBAC)
- Pengaturan profil dan jadwal 3 staf salon.
- Status kehadiran real-time (`Tersedia`, `Melayani`, `Libur`).
- Pengaturan persentase komisi pengerjaan dan pelacak tamu harian.
- Akun Owner dapat membuat akun Admin dan Staf; status dan role akun diverifikasi oleh Cloudflare Worker.
- **Owner**: Akses penuh, pengelolaan akun, reset database, dan pembukuan.
- **Admin**: Operasional kasir, booking, pelanggan, dan stok.
- **Staf**: Hanya jadwal yang ditugaskan; tidak dapat mengakses API kasir atau stok.

---

## 🛠️ Arsitektur Teknologi

- **Frontend & Fullstack**: React 18, Vite 5, Tailwind CSS 3
- **Iconography**: Lucide React
- **Palet Desain**: Warm Ivory (`#FAF8F5`), Champagne Beige/Gold (`#C5A880`, `#D4AF37`), Dark Charcoal (`#1C1B1F`), White
- **Penyimpanan State**: Cloudflare D1 dengan cache lokal; login dan otorisasi memerlukan koneksi Worker.
- **Bahasa & Lokalisasi**: 100% Bahasa Indonesia, Format Rupiah (`Rp`), Zona Waktu WIB

---

## 🔐 Keamanan Data

- **Tidak ada API key di frontend.** Secret wajib disimpan di backend; hanya variabel `VITE_*` yang masuk ke bundle publik.
- **Autentikasi server-side**: password di-hash PBKDF2, sesi cookie `HttpOnly`/`Secure`/`SameSite=Strict`, berakhir maksimal 30 menit.
- Kredensial login demo hanya membuka mode simulasi di frontend; bukan akun server dan tidak memberi sesi/API access. Akun Owner menggunakan autentikasi server dan bootstrap administratif terpisah.
- RBAC diterapkan pada endpoint Worker; akun Staf hanya menerima jadwal miliknya tanpa nomor telepon atau catatan pelanggan.
- Mutasi POS dan stok menggunakan lock bersama, idempotency key untuk replay aman, transaksi D1 atomik, serta proteksi agar saldo stok tidak negatif.
- Halaman masuk menyediakan akun demo publik yang dapat diisi otomatis dari kolom email/password. Akun itu membuka seluruh modul dengan data fiktif; perubahan hanya sementara di memori browser, tidak disimpan atau disinkronkan, dan tidak memakai kredensial Owner.
- **Mode Privasi** aktif secara default: nomor HP, alamat, dan tanggal lahir pelanggan disamarkan. Hanya Owner/Admin yang dapat menampilkannya.
- **Ekspor CSV** dilindungi dari formula injection.
- **Security header** (CSP, HSTS, anti-frame, referrer policy) dikonfigurasi di `vercel.json`.
- Jalankan `npm run security:check` sebelum commit untuk memindai potensi secret.

Detail lengkap, batasan, dan checklist produksi ada di [SECURITY.md](SECURITY.md).

### Inisialisasi Cloudflare

Setelah secret Worker dan database D1 dikonfigurasi, deploy aplikasi. Bootstrap Owner hanya boleh dijalankan melalui proses administratif tepercaya; halaman publik tidak meminta atau menampilkan bootstrap secret. Hapus secret bootstrap setelah akun Owner pertama dibuat:

```bash
npx wrangler secret put AUTH_SECRET
npx wrangler secret put BOOTSTRAP_SECRET
npx wrangler d1 migrations apply pu-salon-db --remote
npm run build
npx wrangler deploy
npx wrangler secret delete BOOTSTRAP_SECRET
```

Gunakan secret acak minimal 32 byte. Jangan menaruh secret di frontend, `.env` ter-commit, atau repository.

---

## 💻 Panduan Menjalankan Aplikasi Secara Lokal

### Prasyarat
- Node.js versi 18+ atau 20+ / LTS
- npm versi 9+

### Langkah Instalasi
```bash
# 1. Clone repositori
git clone https://github.com/lucrra/PU-Salon-SIM.git

# 2. Masuk ke direktori proyek
cd PU-Salon-SIM

# 3. Instal dependensi
npm install

# 4. Jalankan server pengembangan
npm run dev

# 5. Build untuk produksi
npm run build

# 6. Preview build produksi
npm run preview
```

---

*Hak Cipta © 2026 PU Salon & Barbershop. Seluruh hak cipta dilindungi undang-undang.*
