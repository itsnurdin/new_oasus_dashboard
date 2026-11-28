# Panduan: akses dashboard lama lewat SSH tunnel, dan ganti password dashboard baru

Terakhir diverifikasi: 2026-11-29. Server: `oasusserver` (AWS, `54.183.150.92`).

## Latar belakang singkat

Hanya port 3000 yang terbuka ke internet (security group tidak bisa diubah). Port itu sekarang dipakai dashboard **baru**:

| Dashboard | Alamat | Akses |
| --- | --- | --- |
| Baru (`oasus-v2`) | `https://oasus-infra.duckdns.org:3000` | Publik, HTTPS, wajib login |
| Lama (`dashboard2-frontend`) | `127.0.0.1:3000` di dalam VM | Hanya lewat SSH tunnel |

Dashboard lama tetap berjalan, hanya tidak lagi terbuka ke internet.

## A. Membuka dashboard lama lewat tunnel (cara baru: pasang sekali, tanpa terminal terbuka)

Semua langkah dijalankan di **Mac Anda**, bukan di VM. Cara yang disarankan memasang tunnel sebagai LaunchAgent macOS. Tunnel menyala sendiri saat Anda login, menyala lagi setelah jaringan putus atau Mac tidur, dan tidak butuh terminal terbuka.

1. Pasang sekali:
   ```bash
   cd new_oasus_dashboard
   deploy/scripts/old-dashboard-tunnel.sh install
   ```
   (Host SSH lain: tambahkan namanya di akhir perintah.)
2. Buka browser ke **`http://127.0.0.1:3000`**. Sengaja `http`, bukan `https`: lalu lintas sudah terenkripsi oleh SSH.
3. Cek atau lepas:
   ```bash
   deploy/scripts/old-dashboard-tunnel.sh status      # "open (LaunchAgent)" = siap dipakai
   deploy/scripts/old-dashboard-tunnel.sh uninstall   # hapus; tunnel mati dan tidak menyala lagi
   ```

Syarat: SSH harus bisa masuk tanpa diminta password. Jika kunci Anda memakai passphrase, simpan sekali ke keychain: `ssh-add --apple-use-keychain ~/.ssh/<nama-kunci>`. Jika `status` bilang "installed but not listening yet", lihat `$TMPDIR/oasus-old-dashboard-tunnel.log`.

Cara manual (sementara, hanya untuk sesi login ini, tidak menyala lagi setelah putus): `old-dashboard-tunnel.sh start`, `status`, `stop`. Skrip `install` otomatis menutup tunnel manual yang sedang berjalan.

### Halaman Pipeline Data di dashboard lama

Menu: **Market Views, lalu Pipeline Data**. Diuji 2026-11-29 lewat browser headless dengan tunnel: halaman terbuka tanpa error dan memanggil `/api/v1/pipeline/all`.
- Rentang tanggal bawaan halaman adalah **2025-05-01 sampai 2025-05-10**, jadi saat pertama dibuka tertulis "No data for this range". Itu bukan error. Ubah tanggal ke **2026-09-01 sampai 2026-09-30**.
- Hasil yang terlihat: AMarkets ETH 1849, AMarkets BTC 1699, Poly ETH 2262, Poly BTC 1923, FX ETH 1819, FX BTC 1714 (total 11.266 baris).

### Kenapa port lokal harus 3000

Halaman dashboard lama memanggil API langsung ke `http://54.183.150.92:8000` (alamat itu tertanam saat build), bukan lewat port yang sama. Backend lama hanya mengizinkan CORS dari `http://127.0.0.1:3000` dan `http://localhost:3000` (selain alamat server). Bila tunnel dibuka di port lokal lain (mis. 13000), browser memblokir panggilan API dan halaman menampilkan **"Failed to fetch data. Please try again."**

Port 3000 di Mac harus bebas. Jika sedang dipakai aplikasi lain, skrip berhenti dengan pesan; hentikan aplikasi itu dulu (`lsof -iTCP:3000 -sTCP:LISTEN`).


### Jika tidak bisa dibuka

| Gejala | Penyebab umum | Cek |
| --- | --- | --- |
| Browser: connection refused | Tunnel belum terpasang atau macet | `old-dashboard-tunnel.sh status`; jika "closed" jalankan `install` |
| "Failed to fetch data" | Port lokal bukan 3000 (CORS) atau port 8000 server tertutup | Pakai port 3000; `curl -s -o /dev/null -w "%{http_code}\n" http://54.183.150.92:8000/health` harus 200 |
| Halaman kosong atau 502 | Kontainer lama mati | `ssh oasusserver 'docker ps --filter name=dashboard2-frontend'` |
| `curl` di VM gagal | Bind berubah | `ssh oasusserver 'curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3000/'` harus `200` |

## B. Mengembalikan dashboard lama ke port publik (rollback)

Hanya bila dashboard baru dimatikan atau dipindah ke port lain. Jangan lakukan ini selama dashboard baru memakai port 3000, karena bentrok.

```bash
ssh oasusserver
cd /home/admin/dashboard2
cp docker-compose.yml.bak-20261128-pre-v2 docker-compose.yml     # file asli sebelum diubah (baris 62 = "3000:80")
docker compose up -d --no-build --no-deps frontend
```

## C. Mengganti password dashboard baru

Password disimpan di server hanya sebagai hash scrypt (`FRONTEND_OASUS_ACCESS_HASH` di `/home/admin/oasus-v2/deploy/.env`). Skrip `deploy/scripts/change-password.sh` membuat hash di Mac Anda, mengirim **hash saja** lewat SSH, menukar baris di `.env` (setelah backup), lalu membuat ulang kontainer `web` saja.

1. Jalankan di Mac, dari folder repo `new_oasus_dashboard`:
   ```bash
   deploy/scripts/change-password.sh
   ```
   (Jika host SSH Anda bukan `oasusserver`: `deploy/scripts/change-password.sh namahost`.)
2. Ketik password baru (panjang dan karakter bebas, tidak terlihat di layar; server menerima 1 sampai 256 karakter), ulangi sekali.
3. Skrip mencetak `remote: web recreated and healthy (backup .env.bak-...)`.
4. Buka `https://oasus-infra.duckdns.org:3000` dan login dengan password baru.

Yang terjadi otomatis:
- `FRONTEND_SESSION_SECRET` ikut diganti, jadi semua sesi login lama keluar.
- Bila kontainer tidak sehat dalam 60 detik, backup `.env` dipulihkan dan `web` dibuat ulang lagi (password lama kembali berlaku).
- Dashboard lama dan kontainer lain tidak disentuh. Downtime dashboard baru hanya beberapa detik.

Saran: buat password dengan password manager, simpan di sana, jangan kirim lewat chat.

### Membersihkan backup lama

Setiap penggantian membuat `deploy/.env.bak-<waktu>` (mode 600, hanya berisi hash). Hapus yang sudah tidak perlu:
```bash
ssh oasusserver 'ls -l /home/admin/oasus-v2/deploy/.env.bak-*'
ssh oasusserver 'rm /home/admin/oasus-v2/deploy/.env.bak-<waktu>'
```

## D. Mengganti token DuckDNS (setelah regenerate di duckdns.org)

```bash
deploy/scripts/put-duckdns-token.sh | ssh oasusserver "umask 077; cat > /home/admin/oasus-v2/deploy/secrets/duckdns_token && chmod 600 /home/admin/oasus-v2/deploy/secrets/duckdns_token"
ssh oasusserver 'cd /home/admin/oasus-v2/deploy && OASUS_RELEASE_TAG=$(cat .release-current) docker compose restart edge'
```
Token hanya dipakai untuk memperbarui sertifikat (sekitar tiap 60 hari). Setelah restart, cek `docker logs oasus-v2-edge-1` tidak menampilkan error `duckdns`.
