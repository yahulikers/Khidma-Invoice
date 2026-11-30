# Update v3.5 — Tahap 2 (setelah pop-up v3.2.1 terpasang)
Paket ini KUMULATIF: sudah termasuk v3.3 (Dashboard, Excel, 4 template) dan v3.4 (Beranda baru, menu, rekening HP).
Baru di paket ini: **Pengaturan jadi halaman biasa** di navbar (bukan pop-up) dan **kolom rekening dirapikan** (kartu per rekening; di HP tersusun ke bawah).
- Daftar invoice di Beranda menampilkan **Dibuat oleh …** dan, bila pernah dikoreksi, **Diedit oleh …** beserta waktunya.
- Tombol Simpan di Pengaturan versi HP ada di bawah Rekening (sebelum Akun saya); di desktop tetap di kepala halaman.
- **Template invoice** dipilih langsung di **Pratinjau** (teks saja: Klasik · Modern · Ringkas · Elegan); pratinjau berganti seketika.
- **Menu Riwayat** baru di navbar: daftar lengkap + cari + filter + Excel/Cadangkan. Beranda kini berisi ringkasan total dan 5 invoice terbaru.
- Di HP, tombol **＋ Tambah baris / ＋ Tambah pembayaran** pindah ke bawah baris terakhir (di desktop tetap di samping judul).
- Beranda HP: tombol **Lihat semua →** sejajar dengan judul "Invoice terbaru".
- Pengaturan: kartu **Template & bahasa default dihapus**. Invoice baru selalu mulai dengan template Klasik & bahasa Indonesia; ganti di Pratinjau/formulir. "Posisi tanda tangan" pindah ke kartu Tanda tangan & catatan.
- Perbaikan: saat membuka aplikasi yang sudah login, tidak lagi muncul **kilatan halaman login** — kini tampil layar muat (logo + spinner) lalu langsung Beranda.

## Cara kerja
- Aplikasi memeriksa server otomatis: 2 detik setelah dibuka, tiap 5 menit, dan setiap kali Anda kembali ke aplikasi/tab.
- Jika ada berkas inti yang berubah (index.html, js/app.js, css/app.css, css/invoice.css, sw.js) — misalnya setelah Anda
  unggah/edit di GitHub dan Vercel selesai deploy — muncul pop-up **Pembaruan tersedia**:
  - **Perbarui sekarang** → membersihkan cache lama lalu memuat ulang.
  - **Nanti saja** → pop-up tutup, banner tipis "Pembaruan tersedia" tetap di bawah header sampai diperbarui.
- Jika formulir invoice sedang diisi dan belum disimpan, pop-up menampilkan peringatan kuning, dan menekan
  "Perbarui sekarang" meminta konfirmasi dulu agar pekerjaan tidak hilang.
- **Tidak perlu menaikkan nomor versi** setiap kali edit. Cukup commit ke GitHub seperti biasa.
- Menu Pengaturan → bagian bawah halaman: tampil "Versi aplikasi v3.5" dan tombol **Cek pembaruan** (manual).

## PENTING
Pop-up baru muncul pada HP/PC yang **sudah memakai v3.5**. Jadi pemasangan v3.5 itu sendiri tidak memunculkan pop-up
(tekan Ctrl+Shift+R / tutup-buka aplikasi sekali). Mulai pembaruan berikutnya, semua pengguna otomatis diberi tahu.
Pop-up hanya muncul saat aplikasi dibuka lewat alamat web (https), bukan dari file lokal.

## File yang diunggah ke GitHub (12 file)
index.html · sw.js · js/app.js · css/app.css · css/invoice.css ·
vendor/exceljs.min.js · vendor/exceljs.LICENSE.txt ·
fonts/playfair-display-latin-400-italic.woff2 · fonts/playfair-display-latin-600-normal.woff2 ·
fonts/playfair-display-latin-700-normal.woff2 · fonts/playfair-display.LICENSE.txt · UPDATE-V3.5.md
(Tidak ada config.js di zip ini — konfigurasi Supabase Anda aman.)

## Cara pasang
1. GitHub → **Add file → Upload files** (atau lewat git, lihat panduan sebelumnya) → **Commit changes**.
2. Tunggu Vercel **Ready** → buka aplikasi → **Ctrl+Shift+R** (HP: tutup lalu buka lagi).
3. Supabase: **tidak ada yang diubah**.

## Mengubah sendiri nanti
- Teks pop-up: `index.html`, cari `id="updModal"`.
- Seberapa sering memeriksa: `js/app.js`, cari `5 * 60 * 1000` (menit × 60 × 1000).
- Berkas yang dipantau: `js/app.js`, daftar `WATCH`.
