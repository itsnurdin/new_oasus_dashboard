# Panduan: akses dashboard lama lewat SSH tunnel, dan ganti password dashboard baru

Terakhir diverifikasi: 2026-11-28. Server: `oasusserver` (AWS, `54.183.150.92`).

## Latar belakang singkat

Hanya port 3000 yang terbuka ke internet (security group tidak bisa diubah). Port itu sekarang dipakai dashboard **baru**:

| Dashboard | Alamat | Akses |
| --- | --- | --- |
| Baru (`oasus-v2`) | `https://oasus-infra.duckdns.org:3000` | Publik, HTTPS, wajib login |
| Lama (`dashboard2-frontend`) | `127.0.0.1:3000` di dalam VM | Hanya lewat SSH tunnel |

Dashboard lama tetap berjalan, hanya tidak lagi terbuka ke internet.

## A. Membuka dashboard lama lewat tunnel (langkah demi langkah)

Semua langkah dijalankan di **Mac Anda**, bukan di VM.

1. Pastikan Anda bisa SSH ke server:
   ```bash
   ssh oasusserver 'echo ok'
   ```
   Harus mencetak `ok`. Jika gagal, periksa `~/.ssh/config` (entri `Host oasusserver`) dan key Anda.

2. Buka tunnel. Perintah ini menahan terminal, biarkan tetap terbuka:
   ```bash
   ssh -N -L 13000:127.0.0.1:3000 oasusserver
   ```
   - `-N`: hanya meneruskan port, tidak membuka shell.
   - `-L 13000:127.0.0.1:3000`: port 13000 di Mac diteruskan ke port 3000 di dalam VM (yaitu dashboard lama).
   - Bila muncul `Address already in use`, port 13000 sedang dipakai. Ganti angka pertama, misalnya `13001`.

3. Buka browser ke `http://127.0.0.1:13000`. Ini sengaja `http`, bukan `https`: lalu lintas sudah terenkripsi oleh SSH.

4. Selesai? Tekan `Ctrl+C` di terminal tunnel.

### Tunnel di latar belakang (opsional)

```bash
ssh -f -N -L 13000:127.0.0.1:3000 oasusserver     # buka
pkill -f "13000:127.0.0.1:3000"                    # tutup
```

### Menjaga tunnel tetap hidup (opsional)

```bash
ssh -N -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -L 13000:127.0.0.1:3000 oasusserver
```

### Jika tidak bisa dibuka

| Gejala | Penyebab umum | Cek |
| --- | --- | --- |
| Browser: connection refused | Tunnel belum jalan atau sudah putus | Jalankan ulang langkah 2 |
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
