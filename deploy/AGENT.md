# Balla — Panduan untuk agent di server produksi

Dokumen ini untuk AI agent (atau operator) yang bekerja **langsung di VPS produksi**. Isinya: aturan, setup dari nol, pengecekan setelah deploy, update, dan penanganan masalah. Penjelasan untuk manusia ada di `DEPLOY.md`.

Semua perintah dijalankan dari folder proyek (tempat `docker-compose.yml`), default `/opt/balla`.

## 0. Aturan keras (jangan dilanggar)

1. **Jangan pernah** jalankan `docker compose down -v`, `docker volume rm`, atau `docker system prune --volumes`. Volume `pgdata` berisi seluruh data (dokumen, kwitansi, berkas KTP, keuangan). Hilang = hilang.
2. **Jangan** tambahkan `ports:` ke service `app` atau `db`. Hanya Caddy yang boleh terbuka (80/443). Kunci login membaca IP dari Caddy; akses langsung membuatnya bisa diakali.
3. **Backup dulu** (`./deploy/backup.sh`) sebelum update, restore, atau perintah SQL yang menulis.
4. **Jangan tampilkan isi `.env`** (password) di output, log, atau laporan. Cukup sebut variabel mana yang terisi atau salah.
5. **Tanya pemilik dulu** sebelum: `restore.sh`, SQL `INSERT/UPDATE/DELETE`, mengganti `DB_PASSWORD`, atau mengubah DNS/firewall.
6. Data bisnis hanya diubah lewat aplikasi, bukan SQL. Keuangan dihitung otomatis dari kwitansi, jadi jangan menambah baris kas "penjualan" secara manual.

## 1. Gambaran sistem

| Container | Isi | Terbuka ke luar |
|---|---|---|
| `db` | PostgreSQL 16, volume `pgdata` | tidak |
| `app` | Node 24 + LibreOffice (membuat PDF), port 3000 internal | tidak |
| `caddy` | HTTPS otomatis (Let's Encrypt), volume `caddy_data` | 80, 443 |

- Skema database diperbarui otomatis saat `app` start (`src/migrations`).
- Admin pertama dibuat dari `.env` **hanya saat tabel users kosong**.
- Health check: `GET /healthz` → `{"ok":true}` (juga mengecek database).
- PDF kosongan (kwitansi/SKU/SPU kosong) di-cache di memori; restart `app` setelah update template.

## 2. Setup dari nol

### 2.1 Cek prasyarat
```bash
uname -a; free -h                 # Linux, RAM minimal 2 GB (LibreOffice)
docker --version && docker compose version || curl -fsSL https://get.docker.com | sh
curl -s https://api.ipify.org; echo      # IP publik server
dig +short <DOMAIN>                       # harus sama dengan IP publik di atas
sudo ss -tlnp | grep -E ':(80|443)\s'     # harus kosong (port belum dipakai program lain)
```
Jika DNS belum mengarah ke IP server: **berhenti** dan minta pemilik mengatur A record. Caddy gagal membuat sertifikat tanpa itu.

Firewall (tanya pemilik dulu bila ufw sudah dipakai dengan aturan lain):
```bash
sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw allow 443/udp && sudo ufw --force enable
```

### 2.2 Ambil kode
```bash
sudo mkdir -p /opt/balla && sudo chown "$USER" /opt/balla
git clone https://github.com/malul29/balla.git /opt/balla && cd /opt/balla
```
(Repo privat: minta pemilik deploy key / token, atau salin folder lewat `scp`.)

### 2.3 Isi `.env`
```bash
cp .env.example .env
sed -i "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 24)/" .env
nano .env   # DOMAIN, ADMIN_USERNAME, ADMIN_PASSWORD (minta ke pemilik, min. 8 karakter)
chmod 600 .env
```
Validasi tanpa menampilkan rahasia:
```bash
grep -q '^DOMAIN=dokumen.contoh.co.id' .env && echo "SALAH: DOMAIN masih contoh"
grep -q '^DB_PASSWORD=ganti' .env && echo "SALAH: DB_PASSWORD masih contoh"
grep -q '^ADMIN_PASSWORD=ganti-password-admin-min-8' .env && echo "SALAH: ADMIN_PASSWORD masih contoh (app menolak start)"
grep -q '^COOKIE_SECURE=false' .env && echo "SALAH: COOKIE_SECURE=false tidak boleh di produksi"
grep -E '^DB_PASSWORD=[A-Za-z0-9]+$' -q .env || echo "SALAH: DB_PASSWORD harus huruf/angka saja"
```
Tidak ada output = aman.

### 2.4 Jalankan
```bash
docker compose up -d --build
docker compose logs -f app    # tunggu "Balla → http://localhost:3000", lalu Ctrl+C
```

### 2.5 Pasang backup harian
```bash
./deploy/backup.sh                                   # uji sekali, harus mencetak "OK backups/…"
( crontab -l 2>/dev/null | grep -v deploy/backup.sh; echo '0 2 * * * cd /opt/balla && ./deploy/backup.sh >> backups/backup.log 2>&1' ) | crontab -
crontab -l | grep backup.sh
```
Ingatkan pemilik: salin folder `backups/` ke luar server secara berkala.

Lanjut ke bagian 3 untuk verifikasi.

## 3. Pengecekan produksi

Jalankan semua, laporkan hasilnya dengan format di bagian 7. Ganti `$D` dengan domain: `D=$(grep ^DOMAIN= .env | cut -d= -f2)`.

| # | Cek | Perintah | Hasil yang benar |
|---|---|---|---|
| 1 | Container jalan | `docker compose ps` | `db` dan `app` status `healthy`, `caddy` `running`; tidak ada `restarting` |
| 2 | App + database | `docker compose exec app node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>r.text()).then(console.log)"` | `{"ok":true}` |
| 3 | HTTPS dari luar | `curl -s https://$D/healthz` | `{"ok":true}` |
| 4 | Sertifikat | `echo \| openssl s_client -connect $D:443 -servername $D 2>/dev/null \| openssl x509 -noout -issuer -enddate` | issuer Let's Encrypt (atau ZeroSSL), tanggal di masa depan |
| 5 | HTTP dialihkan | `curl -sI http://$D \| head -3` | `308` + `Location: https://…` |
| 6 | Hanya 80/443 terbuka | `sudo ss -tlnp \| grep -E ':(3000\|5432)\s'` | kosong |
| 7 | API login hidup | `curl -s -o /dev/null -D - -X POST https://$D/api/auth/login -H 'content-type: application/json' -H 'x-requested-with: x' -d '{"username":"_cek_","password":"_cek_"}' \| head -1` | `401` (bukan 500). Jangan diulang >4 kali: IP terkunci 15 menit |
| 8 | PDF / LibreOffice | `docker compose exec app node -e "const d=require('./lib/docs'),p=require('./lib/pdf');Promise.resolve(d.kwitansiKosong()).then(p.docxToPdf).then(b=>console.log('PDF OK',b.length,b.subarray(0,5).toString()))"` | `PDF OK <angka> %PDF-` |
| 9 | Error di log | `docker compose logs --since 24h app \| grep -iE 'error\|gagal\|fatal' \| tail -20` | kosong, atau hanya 4xx wajar |
| 10 | Disk & memori | `df -h / ; free -h ; docker system df` | disk terpakai < 80%, ada sisa RAM |
| 11 | Backup terbaru | `ls -lt backups/ \| head -3; tail -2 backups/backup.log` | file ≤ 24 jam, ukuran > 0, baris `OK` |
| 12 | Cron backup | `crontab -l \| grep backup.sh` | ada 1 baris |

### 3.1 Konsistensi data (hanya baca)

Keuangan tidak menyimpan salinan; pemasukan penjualan dihitung langsung dari dokumen kwitansi. Cek ini memastikan tidak ada data yang membuat angka melenceng:
```bash
docker compose exec -T db psql -U balla -d balla <<'SQL'
SELECT (SELECT count(*) FROM users) users, (SELECT count(*) FROM units) units, (SELECT count(*) FROM documents) dokumen;
SELECT count(*) AS kwitansi, coalesce(sum(jumlah),0) AS total_kwitansi FROM documents WHERE jenis='kwitansi';
SELECT count(*) AS kas_penjualan_manual FROM kas_transaksi WHERE kategori='penjualan';
SELECT count(*) AS kwitansi_rusak FROM documents WHERE jenis='kwitansi' AND (tanggal IS NULL OR coalesce(jumlah,0)<=0);
SELECT count(*) AS unit_tanpa_dokumen FROM units u WHERE u.status IN ('dipesan','terjual')
  AND NOT EXISTS (SELECT 1 FROM documents d WHERE d.no_unit=u.no_unit);
SQL
```
Yang benar: `kas_penjualan_manual = 0`, `kwitansi_rusak = 0`, `unit_tanpa_dokumen = 0`. `total_kwitansi` harus sama dengan pemasukan kategori penjualan di menu Keuangan (semua periode). Kalau ada yang bukan 0: **laporkan saja, jangan perbaiki lewat SQL**.

Database yang baru dipasang wajar berisi: 1 user (admin), unit stok awal, 0 dokumen.

## 4. Update aplikasi
```bash
cd /opt/balla
./deploy/backup.sh                       # wajib, catat nama filenya
git rev-parse --short HEAD > .last-good  # untuk rollback
git pull --ff-only
docker compose up -d --build
docker compose logs --tail=50 app        # cari "Migrasi database:" dan "Balla →"
```
Lalu ulangi cek 1–3, 8, 9.

**Rollback** bila app gagal start setelah update:
```bash
git checkout "$(cat .last-good)" && docker compose up -d --build
```
Jika migrasi database sudah jalan dan versi lama tetap gagal: **tanya pemilik**, lalu `./deploy/restore.sh backups/<file-sebelum-update>.sql.gz` (perintah ini meminta ketik `ya` dan menimpa semua data).

## 5. Penanganan masalah

| Gejala | Penyebab biasa | Langkah |
|---|---|---|
| `app` terus restart, log `ADMIN_PASSWORD masih isian contoh` | password admin belum diganti di `.env` | minta password ke pemilik, isi `.env`, `docker compose up -d` |
| `app` gagal, log `password authentication failed` | `DB_PASSWORD` diubah setelah database pertama dibuat (Postgres tetap memakai password lama) | kembalikan `DB_PASSWORD` lama di `.env`. Jangan hapus volume |
| `PERINGATAN: belum ada pengguna` | `ADMIN_USERNAME`/`ADMIN_PASSWORD` kosong saat start pertama | isi `.env` lalu restart, atau `docker compose exec app node scripts/create-user.js <user> "<Nama>" admin` |
| HTTPS gagal, log caddy `challenge failed` | DNS belum ke IP ini, atau port 80/443 tertutup | cek 2.1 (dig, ufw, firewall panel VPS) |
| Login berhasil tapi langsung keluar | diakses lewat `http://IP`, bukan `https://domain` | selalu pakai `https://<domain>` |
| `Terlalu banyak percobaan gagal` | 5 kali salah password | tunggu 15 menit, atau `docker compose restart app` (kunci ada di memori) |
| PDF gagal / lambat / container mati saat cetak | RAM habis (LibreOffice) | `free -h`, `docker stats --no-stream`; tambah swap atau RAM |
| Kwitansi kosong masih tampilan lama | PDF kosongan ter-cache | `docker compose restart app` |
| Lupa password admin | — | buat admin baru: `docker compose exec app node scripts/create-user.js admin2 "Admin Cadangan" admin` (password ditanya, dijalankan oleh pemilik karena interaktif), lalu reset password admin lama lewat menu Pengguna |

Log berguna: `docker compose logs --tail=200 app`, `docker compose logs --tail=100 caddy`, `docker compose logs --tail=50 db`.

## 6. Perintah aman sehari-hari
```bash
docker compose ps
docker compose logs --tail=100 app
docker compose restart app
docker compose exec app node scripts/create-user.js budi "Budi Santoso" staff   # peran: admin | keuangan | staff
./deploy/backup.sh
```

## 7. Format laporan ke pemilik

```
Balla produksi — <tanggal>, versi <git rev-parse --short HEAD>
Status: SEHAT | ADA MASALAH
Cek 1–12: <✓ semua> atau <nomor yang gagal + hasil singkat>
Data: <users/units/dokumen>, kwitansi <n> = Rp <total>, anomali: <0 atau rinciannya>
Backup terakhir: <nama file, ukuran>
Tindakan yang saya lakukan: <…>
Butuh keputusan pemilik: <… atau "tidak ada">
```
