# Panduan Setup Supabase, Cloud Run & Testing PWA — Kasir UMKM Pro

## 1. Setup Project Supabase (Free Tier)
1. Buat project gratis di [Supabase](https://supabase.com).
2. Buka **SQL Editor** dan jalankan seluruh isi file `supabase/schema.sql` untuk membuat:
   - 10 tabel inti (`users`, `stores`, `products`, `stock_movements`, `transactions`, `transaction_items`, `customers`, `promos`, `audit_log`, `report_versions`).
   - Kebijakan **Row Level Security (RLS)** dengan prinsip least privilege (`KASIR`, `MANAGER`, `OWNER`).
   - Publikasi `supabase_realtime` + `REPLICA IDENTITY FULL` pada `transactions`, `stock_movements`, dan `products`.
3. Buka **Project Settings → API**, salin `Project URL` dan `anon public key`, lalu masukkan ke Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_APP_URL`

## 2. Deploy ke Cloud Run (Standalone URL Bersih)
1. Build aplikasi:
   ```bash
   npm install
   npm run build
   ```
2. Jalankan server produksi:
   ```bash
   NODE_ENV=production npm start
   ```
3. Deploy ke Google Cloud Run:
   ```bash
   gcloud run deploy kasir-umkm-pro \
     --source . \
     --region asia-southeast1 \
     --allow-unauthenticated \
     --port 3000
   ```
4. URL mandiri (mis. `https://kasir-umkm-pro-xxxxx.run.app`) siap dibuka langsung dari HP tanpa iframe.

## 3. Contoh Role, Hak Akses & PIN Demo
Saat pertama kali membuka aplikasi, buat akun **Owner** pertama beserta **PIN Laporan Keuangan** Anda. Dari menu **Akun → Kelola Akun Staf**, Owner dapat menambahkan:
- **Owner (`OWNER`)**: Akses penuh POS, Produk & FIFO, Pelanggan & Promo, Laporan Keuangan (PIN khusus), Versi Laporan, Jurnal Penyesuaian, & Audit Trail. Contoh PIN: `889900`.
- **Manajer (`MANAGER`)**: Akses POS, Produk & Stok FIFO, Promo, Void/Refund (otorisasi PIN), serta Laporan Keuangan (PIN khusus). Tidak dapat menghapus Audit Trail. Contoh PIN: `123456`.
- **Kasir (`KASIR`)**: Akses Kasir, Hold/Resume Order, Shift Kasir, dan Pelanggan. Diblokir dari Laporan Keuangan, Audit Log, dan pengeditan HPP/Jurnal.

## 4. Cara Testing Real-Time dari 2 HP Berbeda
1. Buka URL aplikasi di **HP 1** (login sebagai Kasir) dan **HP 2** (login sebagai Owner/Manajer atau Kasir kedua).
2. Di **HP 1**, selesaikan satu transaksi pembayaran.
3. Perhatikan **HP 2**: stok produk berkurang otomatis dan transaksi baru muncul di daftar Pesanan / Laporan secara real-time melalui stream sinkronisasi tanpa refresh halaman.
4. Uji juga perubahan harga/stok produk di **HP 2** → katalog kasir di **HP 1** langsung terbarui.

## 5. Cara Testing PWA Install (Android & iOS)
- **Android (Chrome)**:
  1. Buka URL aplikasi via HTTPS.
  2. Ketuk tombol **"Install Aplikasi"** di bilah atas atau menu Chrome → *Install app*.
  3. Buka dari Home Screen; pastikan aplikasi berjalan dalam mode `standalone` tanpa address bar browser.
- **iOS (Safari)**:
  1. Buka URL aplikasi di Safari iPhone/iPad.
  2. Ketuk tombol **"Install di iOS"** untuk panduan, atau ketuk ikon **Share** → **Add to Home Screen**.
  3. Jalankan ikon **Kasir UMKM Pro** dari Home Screen.
- **Mode Offline**:
  1. Aktifkan *Airplane Mode* di HP → indikator **"Mode Offline"** tampil dan app shell tetap termuat; halaman fallback `/offline.html` muncul saat navigasi offline.
