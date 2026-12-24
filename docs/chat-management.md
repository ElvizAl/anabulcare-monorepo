# AnabulCare · Chat Management

Panduan implementasi percakapan untuk **Tanya Anabul** dan **Konsultasi**. Lihat [General Agent](general-agent.md) untuk aturan jawaban, tool dan evaluasi. Nama endpoint, struktur tabel dan event di bawah merupakan usulan teknis yang perlu dicocokkan dengan repo.

## Perilaku yang disepakati

| Aksi | Hasil |
|---|---|
| New Chat | Pengguna memilih GENERAL atau CONSULTATION. Sesi baru memiliki riwayat kosong. |
| Auto Title | Model bersama membuat judul sekali dari pesan pertama. |
| Rename | Judul manual selalu menang atas hasil otomatis. |
| Pin / Unpin | Percakapan tersemat berada di atas daftar utama. |
| Archive / Unarchive | Pindahkan percakapan ke atau dari halaman arsip tanpa menghapus riwayat. |
| Search | Cari judul saja, tanpa membedakan huruf besar dan kecil. Pisahkan pencarian aktif dan arsip. |
| History | Buka kembali sesi beserta pesan dan kartu sumber yang tersimpan. |
| Copy | Salin teks pesan tanpa marker internal atau data tool. |
| Stop | Batalkan proses aktif dan cegah penayangan jawaban yang belum lolos validasi. |
| Delete / Delete All | Hapus permanen setelah konfirmasi. Tidak ada trash atau restore. |

Di luar cakupan MVP adalah edit dan hapus pesan individual, branching, regenerate, serta like/dislike.

## Struktur modul yang diusulkan

| Lokasi | Isi |
|---|---|
| `packages/db/prisma/` | Model Conversation, model memory bawaan Anvia, indeks dan migrasi. |
| `apps/api/src/modules/chat/chat.schema.ts` | Validasi body, filter daftar, cursor, judul dan ID. |
| `apps/api/src/modules/chat/chat.route.ts` | Route Hono, autentikasi, transport SSE dan disconnect. |
| `apps/api/src/modules/chat/chat.service.ts` | Otorisasi, lifecycle chat, pengaitan sesi, penghapusan dan pembatalan. |
| `packages/agents/src/` | Agent, pembuatan judul, memory, validasi sumber dan guardrails. |
| `apps/web/src/` | Sidebar, pencarian, dialog konfirmasi, stream, aktivitas dan kartu sumber. |

Ikuti pola route, service dan schema yang sudah ada di aplikasi. Gunakan satu sumber riwayat pesan agar isi UI dan memory konsisten. Jangan membuat tabel pesan kedua hanya untuk sidebar.

## Metadata Prisma

Contoh awal ini mengasumsikan ID pengguna dan kucing bertipe String. Sesuaikan foreign key, tipe dan relasi balik dengan model User dan Cat yang sebenarnya sebelum migrasi.

```prisma
enum ChatMode {
  GENERAL
  CONSULTATION
}

enum TitleState {
  PENDING
  GENERATING
  GENERATED
  MANUAL
  FAILED
}

model Conversation {
  id            String     @id @default(cuid())
  userId        String
  catId         String?
  mode          ChatMode
  title         String     @default("Chat baru")
  titleState    TitleState @default(PENDING)
  pinnedAt      DateTime?
  archivedAt    DateTime?
  lastMessageAt DateTime   @default(now())
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt

  user User @relation(fields: [userId], references: [id])
  cat  Cat? @relation(fields: [catId], references: [id], onDelete: SetNull)

  @@index([userId, archivedAt, pinnedAt, lastMessageAt, id])
}
```

- Gunakan `Conversation.id` sebagai `sessionId` Anvia. Ambil `userId` dari autentikasi. Session login dan sesi chat memiliki siklus hidup berbeda.
- Mode berlaku sepanjang sesi. Untuk ganti mode, buat percakapan baru. Profil wajib untuk screening konsultasi. Jika profil sudah dihapus, izinkan membaca riwayat dan minta pemilihan profil sebelum screening baru.
- Riwayat asli dan checkpoint compaction berada di Prisma Memory. Simpan kartu sumber yang tervalidasi dengan referensi ke jawaban final yang stabil. Jika store tidak menunjang metadata tersebut, gunakan tabel pendamping berisi metadata saja.
- Batasi pembacaan UI pada pesan pengguna dan jawaban yang disetujui. Audit perilaku penyimpanan Anvia saat proses dibatalkan atau output diblokir. Jangan mengandalkan penyaringan di browser.
- Untuk sesi konsultasi, working memory jika tersedia hanya berlaku pada sesi tersebut. General tidak membaca catatan konsultasi.

## Kontrak HTTP yang diusulkan

Semua route berada di bawah `/api/conversations` dan memerlukan login. Gunakan `404` yang sama untuk resource asing dan yang tidak ditemukan. Validasi kepemilikan percakapan, profil dan run pada setiap operasi.

| Metode dan path relatif | Masukan | Hasil |
|---|---|---|
| POST / | `{ mode, catId? }` | 201, metadata chat baru |
| GET / | `q?, archived?, cursor?, limit?` | 200, daftar dan nextCursor |
| GET /:id | ID percakapan | 200, metadata |
| GET /:id/messages | `cursor?, limit?` | 200, riwayat tampilan dan sitasi |
| PATCH /:id | `{ title?, pinned?, archived? }` | 200, metadata terkini |
| POST /:id/messages | `{ text, requestId }` | Stream SSE untuk satu run |
| POST /:id/runs/:runId/stop | ID percakapan dan run | 202 bila pembatalan diterima, 204 jika sudah selesai |
| DELETE /:id | Konfirmasi di UI | 204 setelah data terhapus |
| DELETE / | Konfirmasi eksplisit termasuk arsip | 204 setelah seluruh chat pengguna terhapus |

Gunakan allowlist untuk PATCH. Tolak upaya mengubah pemilik, mode atau titleState secara langsung. Batasi satu run aktif per percakapan. Gunakan requestId unik per pesan agar retry jaringan tidak membuat pesan atau biaya model ganda.

## Sidebar dan judul

**Daftar.** Letakkan pin terbaru di atas, lalu urutkan berdasarkan lastMessageAt dan ID sebagai pembeda. Rename tidak mengubah urutan aktivitas. Gunakan pagination stabil dengan cursor sesuai urutan tersebut. Kelompokkan chat aktif menurut waktu lokal pengguna. Usulan saat diarsipkan, pertahankan pin dan tampilkan kembali ketika arsip dipulihkan.

**Pencarian.** Tunggu 300 ms setelah input terakhir, batalkan permintaan lama dan reset cursor saat filter berubah. Terapkan filter Prisma `title: { contains: q, mode: "insensitive" }` bersama userId dan status arsip. Jangan kirim isi pesan ke mesin pencari atau Qdrant.

**Auto title.** Tampilkan “Chat baru” sampai judul siap. Setelah pesan pertama tersimpan, jalankan proses terpisah tanpa menunda jawaban agent.

1. Klaim satu kali dengan pembaruan bersyarat dari PENDING ke GENERATING. Hanya proses yang berhasil mengubah satu baris boleh memanggil model.
2. Gunakan pesan pertama sebagai data. Minta judul bahasa Indonesia maksimal enam kata tanpa emoji, kutip atau detail sensitif. Jangan menyimpan prompt judul sebagai pesan percakapan.
3. Validasi hasil. Simpan judul hanya jika status masih GENERATING. Rename mengubah judul dan status menjadi MANUAL dalam satu operasi. Jika chat sudah dihapus, abaikan hasil tanpa membuat ulang baris.
4. Jika hasil gagal atau tidak valid, ubah GENERATING ke FAILED dan pertahankan “Chat baru”. Jangan memanggil ulang model pada pesan berikutnya. Segarkan metadata sidebar setelah proses selesai.

## Streaming dan Stop

Gunakan POST melalui fetch dengan pembacaan stream SSE agar body pesan dan AbortSignal didukung. Nama event berikut milik aplikasi. Petakan event Anvia di backend dan kirim hanya field yang diizinkan.

| Event | Contoh data | Efek UI |
|---|---|---|
| `started` | `{"runId":"r1"}` | Aktifkan tombol Stop. |
| `activity` | `{"runId":"r1","label":"Membaca referensi penyakit"}` | Tampilkan aktivitas tool yang benar-benar dijalankan. |
| `validating` | `{"runId":"r1"}` | Tampilkan pemeriksaan jawaban. |
| `final` | `{"runId":"r1","text":"Halo!","citations":[]}` | Tampilkan jawaban tervalidasi beserta sitasi. |
| `stopped` | `{"runId":"r1"}` | Hentikan indikator tanpa menambah jawaban parsial. |
| `blocked` atau `error` | `{"runId":"r1","message":"Jawaban tidak dapat ditampilkan."}` | Tampilkan pesan aman. |

Setiap run memiliki satu status akhir. Selama guardrails dan pemeriksaan sumber belum selesai, jangan mengirim token jawaban, reasoning, argumen atau hasil mentah tool. Jika tidak ada tool dipanggil, jangan menampilkan status pencarian.

### Urutan pembatalan

1. Browser menandai run sebagai dihentikan, mengirim permintaan Stop melalui request terpisah dan membatalkan pembacaan stream. Jika runId belum diterima, disconnect tetap memicu pembatalan di server.
2. Backend memastikan run milik pengguna dan percakapan yang sama. Hubungkan Stop, disconnect dan batas 60 detik ke AbortController. Teruskan sinyal ke Anvia dan operasi yang mendukung pembatalan.
3. Usulan kebijakan persistensi adalah mempertahankan pesan pengguna yang sudah tersimpan. Jangan menambahkan jawaban setengah jadi ke UI atau konteks berikutnya. Uji khusus interaksi dengan savePolicy turn dan compaction.
4. Tentukan pemenang antara final dan Stop lewat perubahan status bersyarat. Jika Stop menang, abaikan hasil tool atau jawaban yang datang terlambat. Jika final sudah tersimpan, Stop tidak menghapusnya. Muat ulang riwayat saat status browser meragukan.
5. Lepaskan resource di blok finally. Bila koneksi sudah putus, UI tidak perlu menunggu event stopped. Untuk deployment multi-instance, arahkan pembatalan ke proses pemilik run atau gunakan kanal bersama.

## Hard delete

Konfirmasi penghapusan menyebut judul atau cakupan seluruh chat termasuk pin dan arsip. Archive tetap tersedia untuk menyembunyikan chat tanpa kehilangan data.

- Blokir penulisan baru, batalkan run aktif dan tunggu sampai penulis riwayat berhenti. Pastikan callback lama tidak dapat menghidupkan sesi kembali.
- Hapus pesan, checkpoint compaction, metadata sitasi, catatan konsultasi dan sesi memory berdasarkan scope yang benar. Hapus metadata Conversation. Gunakan transaksi jika seluruh operasi berbagi transaksi Prisma. Jika terpisah, buat langkah pembersihan idempoten dan tangani kegagalan sebelum mengembalikan sukses.
- Relasi ke Anvia bersifat logis. Jangan berasumsi bahwa menghapus Conversation otomatis menghapus store. Pastikan Delete All hanya menyentuh sesi milik pengguna yang sedang login.
- Pertahankan akun, profil kucing dan koleksi penyakit bersama. Riwayat di layanan eksternal atau backup memerlukan kebijakan retensi tersendiri.

## Checklist penerimaan

- [ ] Chat baru tidak mengetahui percakapan lama. Membuka ulang chat setelah restart memulihkan konteks sesi yang dipilih.
- [ ] Dua akun tidak dapat membaca, mengubah, menghentikan atau menghapus chat satu sama lain.
- [ ] Rename saat judul otomatis sedang dibuat tetap menang. Judul gagal tetap “Chat baru”.
- [ ] Pencarian hanya cocok dengan judul. Arsip, pin dan pagination konsisten.
- [ ] Stop saat tool aktif dan saat validasi tidak membocorkan jawaban. Pesan berikutnya bisa diproses.
- [ ] Riwayat setelah reload menampilkan nomor sitasi dan kartu sumber yang sama.
- [ ] Hard delete saat run aktif tidak menyisakan memory atau membuat ulang chat. Delete All mencakup arsip dan tidak mengubah akun lain.
