# Balla — Deploy ke VPS

Sistem terdiri dari 3 container: **PostgreSQL** (data), **app** (Node/Express + LibreOffice untuk membuat PDF), dan **Caddy** (HTTPS otomatis).

Untuk AI agent / operator di server: lihat [deploy/AGENT.md](deploy/AGENT.md) (setup, cek produksi, update, troubleshooting).

Setiap dokumen dicetak sebagai **PDF** (dibuat dari tata letak Word oleh LibreOffice di dalam container) dan salinan PDF-nya diarsipkan di database.

## Kebutuhan
- VPS Linux (Ubuntu 22.04/24.04), minimal 1 vCPU / **2 GB RAM** (LibreOffice butuh memori saat membuat PDF)
- Sebuah domain/subdomain yang **A record**-nya mengarah ke IP VPS (mis. `dokumen.sultanaliving.co.id`)
- Port 80 dan 443 terbuka

## 1. Siapkan server (sekali saja)
```bash
# Docker
curl -fsSL https://get.docker.com | sh
# Firewall: hanya SSH + web
sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw allow 443/udp && sudo ufw enable
```

## 2. Pasang aplikasi
Salin folder proyek ke server (mis. ke `/opt/balla`), lalu:
```bash
cd /opt/balla
cp .env.example .env
nano .env        # isi DOMAIN, DB_PASSWORD (openssl rand -hex 24), ADMIN_USERNAME/ADMIN_PASSWORD
docker compose up -d --build
docker compose logs -f app     # tunggu "Balla → http://localhost:3000"
```
Buka `https://<domain-anda>` dan login dengan akun admin dari `.env`. Sertifikat HTTPS diurus Caddy otomatis (butuh DNS sudah benar).

**Langkah pertama setelah login:** menu *Pengguna & Aktivitas* → tambah akun staf/sales, lalu klik *Ubah password* untuk akun admin.

## 3. Peran
| | Admin | Keuangan | Staf |
|---|---|---|---|
| Membuat dokumen (SKU, Pemesanan, Kwitansi, Tanda Terima), prospek, berkas KPR, progres, gudang (catat mutasi) | ✔ | ✔ | ✔ |
| Melihat riwayat dokumen & stok unit | ✔ | ✔ | ✔ |
| Tagihan, Komisi Sales, Pembatalan, Keuangan (kas, SPK), Laporan Penjualan, nilai/harga gudang, denda serah terima | ✔ | ✔ | ✘ |
| Tambah/ubah unit, ubah status stok, koreksi dokumen, jadikan pemesan, hapus prospek, data master gudang | ✔ | ✘ | ✘ |
| Kelola pengguna, lihat log aktivitas | ✔ | ✘ | ✘ |

Setiap dokumen mencatat siapa pembuatnya. Akun yang dinonaktifkan atau di-reset passwordnya langsung keluar dari semua sesi.

## 3b. Berkas unggahan (KTP, NPWP, KK, rekening koran, surat nikah)
Berkas yang diunggah staf pada SKU/SPU disimpan **di dalam database** (bukan di folder terpisah), jadi ikut tercadangkan oleh `backup.sh`/cron di bawah dan ikut terpulihkan saat restore. Perkiraan ruang: scan 1–3 MB per berkas, 2–5 berkas per dokumen. Berkas yang diunggah tetapi dokumennya tidak jadi dicetak dihapus otomatis setelah 24 jam.

## 4. Cadangan (WAJIB)
```bash
./deploy/backup.sh                 # coba sekali
crontab -e                         # lalu tambahkan:
0 2 * * * cd /opt/balla && ./deploy/backup.sh >> backups/backup.log 2>&1
```
Backup harian disimpan di `backups/` (30 hari terakhir). **Salin folder itu ke tempat lain** (komputer kantor / cloud storage) secara berkala — backup di server yang sama tidak melindungi bila server hilang.

Pulihkan: `./deploy/restore.sh backups/balla-YYYY-MM-DD-HHMM.sql.gz`

## 5. Update aplikasi

Dari versi yang membuka aplikasi di port 3001 (tanpa Caddy): isi `DOMAIN` di `.env`, pastikan port 80/443 terbuka dan DNS sudah ke server, lalu buka aplikasi lewat `https://<domain>` — `http://IP:3001` tidak dipakai lagi.
```bash
cd /opt/balla
# salin kode terbaru, lalu:
docker compose up -d --build
```
Skema database diperbarui otomatis saat aplikasi start (folder `src/migrations`). Lakukan backup dulu sebelum update.

## 6. Memindahkan data dari versi lama (SQLite)
Jika sebelumnya sudah memakai versi SQLite dan ada data yang harus dipertahankan: salin `data/sultana.db` dan `data/counter.json` ke folder `data/` di server, lalu
```bash
docker compose exec app node scripts/migrate-sqlite.js
```
Aman dijalankan ulang (data yang sudah ada dilewati). Nomor surat berlanjut dari nomor terakhir.

## Perintah berguna
```bash
docker compose ps                          # status
docker compose logs --tail=100 app         # log aplikasi
docker compose exec app node scripts/create-user.js budi "Budi Santoso" staff   # tambah user lewat terminal
docker compose restart app
```

## Catatan keamanan
- Database tidak dibuka ke internet (tanpa `ports`); hanya container app yang dapat mengaksesnya.
- Aplikasi juga tidak dibuka langsung: hanya Caddy yang meneruskan ke port 3000. Jangan menambahkan `ports` pada service app — kunci login membaca IP dari proxy, dan akses langsung lewat HTTP membuat kunci itu bisa diakali serta cookie login tidak tersimpan.
- Password disimpan ter-hash (scrypt); sesi memakai cookie `HttpOnly`, `Secure`, `SameSite=Lax`; login dikunci 15 menit setelah 5 kali gagal.
- Jangan menaruh file `.env` di tempat yang dapat diakses orang lain.

## Menjalankan di komputer sendiri (pengembangan)
```bash
# sekali saja, untuk membuat PDF di komputer sendiri:
brew install --cask libreoffice

npm install
npm run dev        # PostgreSQL bawaan + aplikasi di http://localhost:3000  (login: admin / admin12345)
npm test           # tes otomatis terhadap PostgreSQL asli (tes PDF dilewati bila LibreOffice tidak ada)
```

