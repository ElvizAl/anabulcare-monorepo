# Autentikasi AnabulCare

Gunakan panduan ini untuk menjalankan auth secara lokal, menelusuri sesi dari browser sampai PostgreSQL, dan menguji perubahan. Registrasi membuat akun. Pengguna tetap perlu login untuk mendapatkan sesi.

## Menjalankan di lokal

Jalankan perintah berikut dari root monorepo dengan PowerShell. Auth hanya memerlukan PostgreSQL. Redis, Qdrant, dan kunci API model AI tidak diperlukan untuk alur ini.

```powershell
pnpm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d --wait postgres
```

Periksa `.env`. Jika `JWT_SECRET` masih kosong, buat nilai baru dengan perintah berikut dan simpan hasilnya sebagai `JWT_SECRET`. Pertahankan nilai yang sudah dikonfigurasi agar JWT yang masih aktif tetap dapat diverifikasi. Jangan masukkan secret atau token ke Git.

```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

| Variabel | Nilai atau format | Kegunaan |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://postgres:postgres@127.0.0.1:5432/anvia` | PostgreSQL lokal dari Compose |
| `JWT_SECRET` | Wajib, tepat 64 karakter heksadesimal huruf kecil | Tanda tangan JWT dan kunci HMAC untuk menghitung percobaan login |
| `JWT_EXPIRES_IN` | `900` detik | Masa berlaku access token, 15 menit |
| `REFRESH_TOKEN_EXPIRES_IN` | `604800` detik | Masa berlaku sesi, 7 hari sejak login |
| `PORT` | `3000` | Port API. Jika diubah, sesuaikan juga target proksi Vite |
| `VITE_API_URL` | Opsional, bawaan `/api` | URL dasar Axios sebelum `/v1/auth` |

Pastikan `DATABASE_URL` menunjuk ke database pengembangan yang dimaksud. Perintah `db:deploy` menerapkan semua migrasi yang tertunda di database itu.

```powershell
pnpm db:generate
pnpm db:deploy
pnpm dev
```

Buka alamat Vite yang tercetak di terminal, lalu masuk ke `/register` atau `/login`. Untuk mengecek API secara terpisah, jalankan `Invoke-RestMethod http://127.0.0.1:3000/health`. Respons `data.status` bernilai `ok` menandakan server merespons. Endpoint ini tidak menjalankan kueri database.

## Alur sesi web

1. **Registrasi.** Form memeriksa konfirmasi kata sandi. Web hanya mengirim `name`, `email`, dan `password`. Server menormalisasi email, membuat akun dengan peran `USER`, lalu web mengarahkan pengguna ke halaman login.
2. **Login.** Web mengirim `platform: "web"`. API mencatat percobaan login. Jika berhasil, API membuat `Session` dan `RefreshToken`, mengembalikan access token lewat JSON, dan memasang cookie `anabulcare_refresh_token`.
3. **Profil.** Axios menambahkan `Authorization: Bearer <accessToken>`. Middleware memeriksa JWT, mencocokkan `sub` dan `sid` dengan pengguna dan sesi aktif di database, lalu meneruskan permintaan ke handler.
4. **Muat ulang.** Access token hanya ada di memori tab. Saat token tidak ada, `useCurrentUser` mencoba `POST /refresh` dengan cookie sebelum memanggil `GET /me`. Jika belum pernah login, `401` dari refresh dapat terjadi dan web menampilkan status tamu.
5. **Token kedaluwarsa.** Untuk permintaan yang mendukung refresh, interceptor Axios mencoba refresh satu kali setelah `401` dan mengulang permintaan semula. Permintaan bersamaan dalam satu tab berbagi `refreshPromise`. Jika refresh gagal, web menghapus access token dan memberi tahu penyimpanan sesi.
6. **Logout.** API mencabut sesi yang ditemukan dari refresh token dan menghapus cookie. Hook web tetap membersihkan state lokal jika permintaan logout gagal. Saat koneksi terputus, tampilan keluar saja belum membuktikan sesi di server sudah dicabut.

Cookie memakai `HttpOnly`, `SameSite=Lax`, dan `Path=/`. API menentukan `Secure` dari `X-Forwarded-Proto` atau protokol URL. Saat memakai reverse proxy, pastikan header protokol dan alamat klien diteruskan secara benar.

## Kontrak HTTP

Alamat dasar langsung adalah `http://127.0.0.1:3000/v1/auth`. Melalui Vite, gunakan `/api/v1/auth`. Proksi menghapus awalan `/api`. Kirim body sebagai JSON. Respons berhasil berbentuk `{ "success": true, "data": ... }`. Respons gagal dapat memuat `message` dan `details`.

| Metode dan path | Input atau kredensial | Hasil |
| --- | --- | --- |
| `POST /register` | `name`, `email`, `password` | `201` dan profil pengguna. Email duplikat menghasilkan `409` |
| `POST /login` | `email`, `password`, opsional `platform` dan `deviceName` | `200` dan sesi. Kredensial salah menghasilkan `401` |
| `POST /refresh` | Cookie atau `refreshToken` di body | `200` dan token baru. Token lama ditandai sudah digunakan |
| `POST /logout` | Cookie atau `refreshToken` di body | `200` dengan `data: null`. Cookie dihapus meski token tidak ditemukan |
| `POST /logout-all` | Bearer | Mencabut semua sesi milik pengguna |
| `GET /me` | Bearer | Profil pengguna saat ini |
| `GET /sessions` | Bearer | Daftar sesi aktif dengan penanda `current` |
| `DELETE /sessions/:id` | Bearer dan UUID sesi | Mencabut sesi aktif milik pengguna. Sesi yang tidak cocok menghasilkan `404` |
| `GET /login-history?page=1&limit=10` | Bearer | `items` dan `meta`. Batas `limit` adalah 1–100 |

**Perbedaan klien web dan nonweb.** Login selalu memasang cookie. Jika `platform` bernilai `web`, JSON hanya berisi `accessToken`, `tokenType`, dan `expiresIn` di dalam `data`. Untuk platform lain atau jika `platform` tidak dikirim, JSON juga memuat `refreshToken`. Refresh dan logout mengutamakan cookie. Refresh melalui body tanpa cookie juga mengembalikan refresh token baru di JSON.

## Uji manual dari PowerShell

Jalankan seluruh blok dalam satu terminal PowerShell 7 setelah API dan database siap. Contoh ini membuat satu akun uji dengan email unik dan mempertahankan cookie melalui `WebSession`. Akun tetap ada setelah logout.

```powershell
$base = 'http://127.0.0.1:3000/v1/auth'
$web = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
$post = @{ Method = 'Post'; ContentType = 'application/json'; WebSession = $web }
$email = "uji-$([guid]::NewGuid())@example.com"
$password = "Uji9-$([guid]::NewGuid())"

$signup = @{ name = 'Penguji Anabul'; email = $email; password = $password }
$account = Invoke-RestMethod @post -Uri "$base/register" -Body ($signup | ConvertTo-Json)
$credentials = @{ email = $email; password = $password; platform = 'web' }
$login = Invoke-RestMethod @post -Uri "$base/login" -Body ($credentials | ConvertTo-Json)
$headers = @{ Authorization = "Bearer $($login.data.accessToken)" }
$me = Invoke-RestMethod -Uri "$base/me" -Headers $headers
if ($me.data.id -ne $account.data.id) { throw 'Profil tidak sama dengan akun uji' }

$renewed = Invoke-RestMethod @post -Uri "$base/refresh" -Body '{}'
$headers.Authorization = "Bearer $($renewed.data.accessToken)"
$sessions = Invoke-RestMethod -Uri "$base/sessions" -Headers $headers
if (-not ($sessions.data | Where-Object current)) { throw 'Sesi aktif tidak ditemukan' }

$null = Invoke-RestMethod @post -Uri "$base/logout" -Body '{}'
$result = Invoke-WebRequest -Uri "$base/me" -Headers $headers -SkipHttpErrorCheck
if ($result.StatusCode -ne 401) { throw 'Sesi masih diterima setelah logout' }
'OK — registrasi, login, profil, refresh, sesi dan logout'
```

## Penyimpanan dan batas percobaan

| Model | Data dan perilaku |
| --- | --- |
| `User` | Email unik, nama, peran, dan `passwordHash`. Prisma mengabaikan hash secara default. Service login memintanya secara eksplisit untuk verifikasi |
| `Session` | Pengguna, perangkat, waktu kedaluwarsa, penggunaan terakhir, dan waktu pencabutan. Refresh tidak memperpanjang `expiresAt` |
| `RefreshToken` | Hash SHA-256 dari token acak 32 byte, ID sesi, dan `usedAt`. Satu sesi dapat memiliki beberapa catatan hasil rotasi |
| `LoginAttempt` | Hasil login, waktu, `accountKey`, serta relasi pengguna jika akun ditemukan |

### Cara kata sandi diperiksa

Saat registrasi, nama harus 3–100 karakter. Kata sandi harus 8–128 karakter dengan sedikitnya satu huruf besar, satu huruf kecil, dan satu angka. Server memakai `scrypt` dari `node:crypto` dengan `N=16384`, `r=8`, `p=1`, salt acak 16 byte, dan hasil 64 byte. Format simpan adalah `scrypt$<saltHex>$<hashHex>`. Saat login, server menghitung ulang hasil dengan salt tersimpan dan membandingkannya melalui `timingSafeEqual`.

### Rotasi dan pembersihan

- Refresh berjalan dalam transaksi. Jika dua permintaan membaca token yang sama sebelum salah satunya selesai, permintaan yang kalah dapat menerima `409 Refresh already in progress`. Jika token sudah tercatat digunakan saat dibaca, pemakaian ulang mencabut sesi dan menghasilkan `401`.
- Setiap jam, proses API menghapus sesi kedaluwarsa beserta token terkait. Riwayat login dihapus setelah 90 hari, atau setelah satu jam jika tidak terkait pengguna.
- Pembatas per IP berlaku untuk `/v1/*` sebanyak 100 permintaan per menit. Batas tambahan untuk registrasi adalah 5 per 15 menit, login 5 per menit, dan refresh 20 per menit.
- Pembatas per akun mengecek hingga sembilan percobaan terakhir dalam 15 menit. Setelah lima kegagalan berturut-turut, jeda dimulai dari 30 detik dan berlipat sampai maksimal 300 detik.

## Tes integrasi

Gunakan database PostgreSQL **khusus pengujian** yang sudah dibuat. Ganti URL di bawah sesuai lingkungan uji. Jalankan dalam terminal PowerShell terpisah agar variabel pengujian tidak terbawa ke server pengembangan.

```powershell
$env:NODE_ENV = 'test'
$env:DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:5432/anvia_test'
$env:JWT_SECRET = node -p "require('node:crypto').randomBytes(32).toString('hex')"
pnpm --filter @anvia/db exec prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw 'Migrasi database uji gagal' }
pnpm --filter @anvia/api exec tsx --test tests/auth.test.ts
```

Tes memanggil Hono langsung. Periksa bahwa satu tes lulus dan tidak ada yang dilewati. Tanpa `NODE_ENV=test`, tes dilewati. Skenario mencakup registrasi duplikat, login gagal, rotasi dan penggunaan ulang token, pencabutan sesi, logout semua perangkat, serta batas permintaan.

## Jika terjadi masalah

| Gejala | Pemeriksaan pertama |
| --- | --- |
| Prisma `P1001` | Jalankan `docker compose ps postgres`. Cocokkan host, port, dan nama database dengan `DATABASE_URL` |
| API gagal saat membaca `JWT_SECRET` | Periksa format 64 karakter heksadesimal huruf kecil dan jalankan ulang API |
| Login berhasil tetapi refresh gagal | Periksa cookie pada respons login dan request refresh. Gunakan host yang konsisten selama pengujian, misalnya selalu `localhost` |
| `429` | Periksa batas IP dan akun di atas. Menjalankan blok uji berulang kali juga memakai kuota |
| `503 Unable to identify client` | Periksa informasi koneksi yang diterima API dan konfigurasi proksi di depan Hono |

## Peta kode

| Bagian | Lokasi |
| --- | --- |
| Validasi input dan konfigurasi | [Schema auth](../packages/shared/src/schemas/auth.ts) · [Environment](../packages/env/src/index.ts) |
| Penyimpanan | [Schema Prisma](../packages/db/prisma/schema.prisma) · [Prisma Client](../packages/db/src/client.ts) · [Migrasi auth](../packages/db/prisma/migrations/20261224000000_auth/migration.sql) |
| HTTP dan logika sesi | [Route](../apps/api/src/modules/auth/auth.route.ts) · [Service](../apps/api/src/modules/auth/auth.service.ts) · [Cookie](../apps/api/src/modules/auth/auth-cookie.ts) |
| Verifikasi | [Password](../apps/api/src/shared/utils/password.ts) · [JWT](../apps/api/src/shared/utils/jwt.ts) · [Middleware](../apps/api/src/shared/middlewares/authenticate.middleware.ts) |
| Operasional | [Pembatas login](../apps/api/src/modules/auth/login-limit.ts) · [Pembersihan sesi](../apps/api/src/modules/auth/session-cleanup.ts) |
| Web | [Hook auth](../apps/web/src/modules/auth/hooks/use-auth.ts) · [Axios](../apps/web/src/shared/lib/api-client.ts) · [Penyimpanan token](../apps/web/src/shared/lib/auth-storage.ts) |
| Pengujian | [Tes integrasi](../apps/api/tests/auth.test.ts) |
