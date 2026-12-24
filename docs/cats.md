# Kucingku — profil kucing di AnabulCare

Di halaman `/cats`, pengguna yang sudah login dapat menambah, melihat, mengedit, dan menghapus profil kucing. Profil juga tersedia di pemilih kucing pada halaman `/chat`.

**Profil tersimpan di PostgreSQL setelah migrasi diterapkan.** Setiap akun hanya dapat mengelola profil miliknya. Foto pilihan disimpan di browser. Pemilih kucing di chat memakai profil dari API, sementara percakapan masih berupa demo.

## Mencoba fitur

1. Ikuti [panduan autentikasi](auth.md) untuk menjalankan PostgreSQL, API, dan web. Jalankan `pnpm db:generate` dan `pnpm db:deploy` dari root proyek untuk membuat Prisma Client dan menerapkan [migrasi Cats](../packages/db/prisma/migrations/20261224010000_add_cats/migration.sql). Login dengan akun uji.
2. Buka **Kucingku** di `/cats`. Tambahkan kucing bernama **Milo**. Nama saja cukup untuk membuat profil.
3. Edit Milo, isi berat `4.2` kg dan pilih status vaksinasi. Simpan, lalu periksa detailnya.
4. Pilih salah satu foto yang tersedia. Buka chat lewat navigasi aplikasi di tab yang sama. Periksa apakah Milo muncul di pemilih kucing.
5. Kembali ke Kucingku, pilih Milo, lalu konfirmasi penghapusan. Profil dan pilihan fotonya dihapus.

## Data profil

[Formulir](../apps/web/src/modules/cats/components/cat-form.tsx) memakai [schema form](../apps/web/src/modules/cats/schemas/cat.schema.ts). Halaman mengubah nilai form menjadi `CreateCatInput` sebelum menyimpan. [Schema profil](../packages/shared/src/schemas/cat-profile.ts) mendefinisikan tipe dan aturan berikut.

| Properti | Aturan | Nilai awal atau saat kosong |
| --- | --- | --- |
| `name` | Wajib, 1–100 karakter setelah spasi tepi dibuang | Nama kosong ditolak |
| `breed` | Ras, maksimal 100 karakter | `null` |
| `gender` | `MALE`, `FEMALE`, `UNKNOWN` | `UNKNOWN` |
| `birthDate` | Tanggal lahir dalam format `YYYY-MM-DD`, paling lambat hari ini menurut zona `Asia/Makassar` | `null` |
| `weight` | Angka dalam kilogram, harus lebih besar dari nol | `null` |
| `isNeutered` | Pilihan `yes` dan `no` diubah menjadi `true` dan `false` | `null` berarti belum diketahui |
| `vaccinationStatus` | `COMPLETE`, `INCOMPLETE`, `UNVACCINATED`, `UNKNOWN` | `UNKNOWN` |
| `medicalHistory` | Catatan riwayat kesehatan, maksimal 5.000 karakter | `null` |

Contoh input untuk membuat profil melalui `catsApi.create` di kode web berikut memakai data fiktif.

```json
{
  "name": "Milo",
  "breed": "Domestik",
  "gender": "MALE",
  "birthDate": "2024-05-12",
  "weight": 4.2,
  "isNeutered": null,
  "vaccinationStatus": "UNKNOWN",
  "medicalHistory": null
}
```

Prisma membuat UUID dan mencatat waktu pembuatan serta pembaruan. API mengambil `userId` dari sesi. Input yang menyertakan `userId` atau perubahan kosong ditolak dengan status `400`. Kolom yang tidak dikirim saat edit tetap mempertahankan nilai sebelumnya.

## Alur di aplikasi web

[Halaman Kucingku](../apps/web/src/modules/cats/pages/cats-page.tsx) memeriksa sesi lewat `useCurrentUser()`. Pengunjung tanpa sesi melihat ajakan masuk. Jika layanan akun gagal merespons, halaman menampilkan tombol **Coba lagi**.

| Fungsi di [cats.api.ts](../apps/web/src/modules/cats/api/cats.api.ts) | Perilaku saat ini |
| --- | --- |
| `list(page, signal)` | Mengambil 10 profil per halaman mulai dari halaman 1. Hasil memuat `items` dan `meta` berisi `page`, `limit`, `total`, `totalPages` |
| `listAll(signal)` | Mengembalikan semua profil untuk pemilih kucing di chat |
| `create(input)` | Menempatkan profil baru di awal daftar. Halaman kembali ke halaman 1 dan memilih profil baru |
| `update(id, input)` | Menggabungkan perubahan dengan data yang ada. ID yang tidak ditemukan atau milik akun lain menghasilkan status `404` |
| `delete(id)` | Mengeluarkan profil dari daftar. Jika halaman selain halaman 1 menjadi kosong, tampilan mundur satu halaman |

TanStack Query memakai kunci `["cats", userId, page]` untuk daftar dan `["cats", userId, "chat"]` untuk [pemilih di chat](../apps/web/src/modules/chat/chat-route-view.tsx). Setelah tambah, edit, atau hapus, halaman menandai semua kueri berawalan `["cats", userId]` agar datanya diperbarui.

### Foto

[Pemilih foto](../apps/web/src/modules/cats/components/cat-photo-picker.tsx) menyediakan sembilan gambar dari [public/kucing](../apps/web/public/kucing). [Pengelola foto](../apps/web/src/modules/cats/cat-photos.ts) menyimpan ID gambar di `localStorage` dengan kunci `anabulcare.cat-photo.<userId>.<catId>`. Tidak ada unggahan berkas ke server.

Pilihan foto bertahan setelah halaman dimuat ulang di browser yang sama. Perangkat lain dapat memuat profil dari akun yang sama, tetapi tidak otomatis mendapat pilihan foto tersebut.

## API profil kucing

[Router](../apps/api/src/modules/index.ts) memasang [route Cats](../apps/api/src/modules/cat/cat.route.ts) di `/v1/cats`. Web mengaksesnya melalui proksi `/api`. Semua operasi memerlukan `Authorization: Bearer <accessToken>`. Tanpa sesi yang valid, API mengembalikan `401`. [Service](../apps/api/src/modules/cat/cat.service.ts) membatasi kueri dengan ID pengguna. Daftar diurutkan dari profil terbaru.

| Endpoint | Fungsi |
| --- | --- |
| `POST /v1/cats` | Membuat profil dan mengembalikan status `201` |
| `GET /v1/cats?page=1&limit=10` | Mengambil daftar profil milik pengguna |
| `GET /v1/cats/:id` | Membaca satu profil berdasarkan UUID |
| `PATCH /v1/cats/:id` | Memperbarui sebagian data profil |
| `DELETE /v1/cats/:id` | Menghapus profil |

## Pemeriksaan manual

| Skenario | Hasil yang diharapkan |
| --- | --- |
| Isi nama dengan spasi saja, berat 0, atau tanggal lahir besok | Form menolak penyimpanan |
| Tambahkan 11 profil | Halaman pertama memuat 10 profil dan halaman kedua memuat satu profil |
| Hapus satu-satunya profil di halaman kedua | Tampilan kembali ke halaman pertama |
| Ganti akun tanpa memuat ulang halaman | Daftar kucing akun sebelumnya tidak muncul |
| Muat ulang tab setelah membuat profil | Profil tetap muncul setelah sesi dipulihkan |
| Periksa panel Network saat menyimpan profil | Tambah memanggil `POST /api/v1/cats` dan edit memanggil `PATCH /api/v1/cats/:id` |

## Tes integrasi

Siapkan database uji terpisah dengan kedua migrasi dan variabel lingkungan sesuai [panduan auth](auth.md#tes-integrasi). Jalankan `pnpm --filter @anvia/api exec tsx --test tests/cats.test.ts`. [Tes Cats](../apps/api/tests/cats.test.ts) memeriksa validasi, operasi profil, paginasi, dan akses lintas akun. Pastikan tes tidak dilewati karena `NODE_ENV` belum disetel ke `test`.
