# Agentic Hybrid RAG untuk AnabulCare

**Status — rancangan implementasi.** Dataset berisi 50 entri penyakit dan kondisi kucing. Qdrant sudah tercantum di [Compose](../compose.yaml). Pipeline ingest, pencarian hybrid, dua tool agent, dan pelaporan Lens belum dipasang di repo ini.

Tujuan sistem adalah membantu screening awal dari keluhan pengguna. Daftar kandidat dipakai untuk membandingkan bukti dan menyusun pertanyaan lanjutan. Urutan pencarian tidak menyatakan probabilitas penyakit atau diagnosis.

## Keputusan inti

| Bagian | Keputusan |
| --- | --- |
| Agent | Satu agent Anvia dengan model DeepSeek 4.1. Agent memilih kapan mencari, mengambil detail, atau bertanya |
| Dokumen | Satu entri JSON menjadi satu point Qdrant dengan dua named vector, `dense` dan `sparse` |
| Dense | `text-embedding-3-small` melalui `@anvia/openai` dengan endpoint Sumopod. 1.536 dimensi dan jarak cosine |
| Sparse | `qdrant/bm25` dijalankan server Qdrant. Aktifkan `modifier: "idf"` pada vektor `sparse` |
| Penggabungan | Ambil maksimal 10 hasil per jalur. Qdrant menggabungkan peringkat dengan RRF dan mengembalikan maksimal 5 kandidat |
| Query | Keluhan asli pengguna untuk kedua jalur, tanpa penulisan ulang, perluasan, atau beberapa pencarian otomatis |
| Penyaringan | Top-K tetap 5. Tanpa ambang skor, reranker tambahan, atau pencocokan alias terpisah |
| Pembaruan | Full rebuild dari seluruh dataset. Tidak ada pelacakan perubahan per entri |
| Keluaran | Ringkasan klinis untuk pencarian, dokumen lengkap untuk detail, sitasi per dokumen |
| Evaluasi | Metrik bawaan Anvia dan laporan di Lens. Tanpa metrik khusus atau sistem evaluasi terpisah |

## Alur satu keluhan

```mermaid
flowchart TD
  U[Keluhan asli] --> A[Agent Anvia]
  A --> S[search_diseases]
  S --> D[Dense · 10 kandidat]
  S --> B[BM25 · 10 kandidat]
  D --> R[RRF di Qdrant]
  B --> R
  R --> K[Maksimal 5 ringkasan]
  K --> P{Bukti cukup untuk memilih kandidat?}
  P -->|Belum| Q[Tanyakan informasi yang kurang]
  P -->|Ya| G[get_diseases · beberapa ID]
  G --> V[Periksa bukti dan sitasi]
  V --> J[Jawaban dan referensi]
```

Contoh input pengguna adalah “Milo dari kemarin nggak mau makan, muntah dua kali, terus tiduran mulu.” Agent mengirim kalimat tersebut apa adanya ke `search_diseases`. Profil kucing dan riwayat percakapan dapat membantu agent menilai hasil, tetapi tidak ditambahkan otomatis ke teks pencarian.

Jika dua kandidat perlu dibandingkan, agent mengambil detail keduanya dalam satu panggilan. Jika keluhan berikutnya memberi informasi baru, agent boleh mencari lagi menggunakan teks asli yang relevan. Jangan menjalankan pencarian berulang hanya untuk memenuhi jumlah kandidat. Saat ada indikasi darurat, prioritaskan arahan mencari pertolongan dokter hewan tanpa menunggu seluruh detail terkumpul.

## Struktur folder dan gaya kode

Mulai dari `packages/agents/`. Pertahankan huruf besar pada `RAG` agar jalur import sama dengan lokasi [dataset](../packages/agents/src/RAG/data/diseases.json) di repo. Saat ini baru `src/index.ts` dan dataset yang tersedia. File lainnya adalah rancangan.

```text
packages/agents/
  scripts/
    ingest.ts
  src/
    index.ts
    lib/
      embedding.ts
      qdrant.ts
    RAG/
      data/
        diseases.json
      config.ts
      document.ts
      retrieval.ts
    tools/
      search-diseases.ts
      get-diseases.ts
```

### Mulai dari file mana?

| Kalau ingin mengubah… | Buka file | Yang perlu diketahui |
| --- | --- | --- |
| Model, dimensi, nama alias, atau Top-K | `src/RAG/config.ts` | Ekspor satu objek `ragConfig`. Gunakan konfigurasi yang sama saat ingest dan pencarian |
| Koneksi ke provider | `src/lib/embedding.ts` dan `src/lib/qdrant.ts` | Buat dan ekspor masing-masing instance sekali per proses |
| Validasi atau isi teks pencarian | `src/RAG/document.ts` | Ekspor `diseaseDatasetSchema`, tipe `Disease`, dan `buildDocumentText` |
| Proses membangun ulang koleksi | `scripts/ingest.ts` | Baca JSON, validasi, embed, tulis point, lalu verifikasi koleksi |
| Cara mencari dan mengambil detail | `src/RAG/retrieval.ts` | Ekspor `searchDiseaseCandidates(query)` dan `getDiseasesByIds(diseaseIds)` |
| Input dan deskripsi tool untuk agent | `src/tools/search-diseases.ts` dan `src/tools/get-diseases.ts` | Gunakan `createTool()` dengan schema Zod. Handler cukup memanggil fungsi retrieval |
| Ekspor yang dipakai aplikasi lain | `src/index.ts` | Ekspor tool yang dibutuhkan. Hindari menjalankan ingest saat modul diimpor |

### Contoh import model dan client

Contoh berikut menunjukkan pembagian kode per file. Sebelum dipakai, tambahkan `@anvia/qdrant` ke dependensi `@anvia/agents` dan validasi `SUMOPOD_API_KEY`, `SUMOPOD_BASE_URL`, serta `QDRANT_URL` di `@anvia/env`. Simpan secret di `.env`.

**`src/RAG/config.ts`**

```ts
export const ragConfig = {
  collection: "cat_diseases_active",
  embedding: {
    model: "text-embedding-3-small",
    dimensions: 1536,
  },
  prefetch: 10,
  topK: 5,
} as const;
```

**`src/lib/embedding.ts`** membuat model yang dipakai bersama oleh ingest dan pencarian.

```ts
import { env } from "@anvia/env";
import { OpenAIClient } from "@anvia/openai";
import { ragConfig } from "../RAG/config";

export const embeddingModel = new OpenAIClient({
  apiKey: env.SUMOPOD_API_KEY,
  baseUrl: env.SUMOPOD_BASE_URL,
}).embeddingModel({
  modelId: ragConfig.embedding.model,
  dimensions: ragConfig.embedding.dimensions,
});
```

**`src/lib/qdrant.ts`** menyediakan koneksi untuk operasi ingest dan retrieval.

```ts
import { env } from "@anvia/env";
import { QdrantVectorClient } from "@anvia/qdrant";

export const qdrant = new QdrantVectorClient({
  url: env.QDRANT_URL,
});
```

### Cara memakai instance yang sama

**`scripts/ingest.ts`** memakai `embedDocuments()` untuk seluruh dataset. Potongan ini menghasilkan embedding dense. Langkah penulisan point dijelaskan di bagian [Ingestion](#ingestion).

```ts
import { readFile } from "node:fs/promises";
import { embedDocuments } from "@anvia/core/embeddings";
import { embeddingModel } from "../src/lib/embedding";
import { buildDocumentText, diseaseDatasetSchema } from "../src/RAG/document";

const file = new URL("../src/RAG/data/diseases.json", import.meta.url);
const diseases = diseaseDatasetSchema.parse(JSON.parse(await readFile(file, "utf8")));

const { documents } = await embedDocuments({
  model: embeddingModel,
  documents: diseases,
  id: (disease) => String(disease.id),
  content: buildDocumentText,
});
```

Saat menyusun point native, gunakan `disease.id` numerik dari dokumen asli. ID string pada contoh di atas adalah ID dokumen Anvia.

**`src/RAG/retrieval.ts`** memakai `embedText()` untuk satu keluhan. Contoh ini menunjukkan bagian awal fungsi pencarian. Lanjutkan dengan [request hybrid](#kontrak-dua-tool) di bawah.

```ts
import { embedText } from "@anvia/core/embeddings";
import { embeddingModel } from "../lib/embedding";
import { qdrant } from "../lib/qdrant";
import { ragConfig } from "./config";

// Di dalam searchDiseaseCandidates(query)
const { embedding } = await embedText({ model: embeddingModel, text: query });
const denseVector = embedding.vector;
const client = await qdrant.nativeClient();
```

**`src/tools/search-diseases.ts`** hanya menghubungkan agent dengan fungsi pencarian.

```ts
import { createTool } from "@anvia/core";
import { z } from "zod";
import { searchDiseaseCandidates } from "../RAG/retrieval";

export const searchDiseases = createTool({
  name: "search_diseases",
  description: "Cari kandidat penyakit dengan keluhan asli pengguna.",
  inputSchema: z.object({ query: z.string().trim().min(1) }),
  handler: ({ query }) => searchDiseaseCandidates(query),
});
```

Ikuti pola yang sama untuk `getDiseases`. Handler meneruskan `diseaseIds` ke `getDiseasesByIds` dalam satu panggilan. Fungsi detail hanya mengambil payload berdasarkan ID, tanpa memanggil `embedText()`.

### Aturan agar kode mudah dibaca

- Gunakan named export dan import langsung dari file asal. Contohnya `import { embeddingModel } from "../lib/embedding"`.
- Pertahankan nama TypeScript dalam `camelCase` dan nama tool yang terlihat oleh agent dalam `snake_case`, seperti `searchDiseases` dan `search_diseases`.
- Pisahkan kode yang berjalan sekali saat ingest dari kode yang berjalan setiap kali agent mencari. Jangan membaca seluruh JSON pada setiap permintaan.
- Gunakan fungsi SDK secara langsung. Tambahkan fungsi lokal hanya bila ada logika aplikasi, seperti memilih enam field ringkasan. Hindari class, factory, atau wrapper yang sekadar meneruskan argumen.
- Simpan detail request Qdrant di ingestion dan retrieval. Agent cukup mengetahui kontrak kedua tool.

**Batas SDK.** Gunakan `createTool()` dari Anvia. Untuk operasi Qdrant, gunakan `QdrantVectorClient.nativeClient()`. Pada `@anvia/qdrant@1.3.0` yang diperiksa di repo referensi, `searchHybrid()` memvalidasi `indices` dan `values`. Sementara itu, BM25 sisi server menerima objek `{ text, model: "qdrant/bm25" }`. Mengatur `mode: "hybrid"` saja tidak mengubah format input tersebut.

Dengan pilihan ini, aplikasi menyusun request native. Qdrant menghitung BM25 dan RRF. Tidak perlu encoder, algoritma fusion, atau loop agent buatan sendiri. Uji lokal sebelumnya memeriksa bentuk request melalui simulasi HTTP. Dukungan server aktual masih perlu diuji saat implementasi.

## Ingestion

### Isi point

Gunakan `disease.id` sebagai ID point numerik agar detail bisa diambil tanpa embedding ulang. Simpan 14 field asli sebagai payload. Dua jalur pencarian memakai teks yang sama.

| Kelompok | Field | Teks pencarian | Payload |
| --- | --- | --- | --- |
| Identitas medis | `name`, `alternateName`, `description` | Ya | Ya |
| Gejala | `commonSigns`, `characteristicSigns`, `emergencySigns` | Ya | Ya |
| Perawatan | `treatment`, `prevention`, `warnings` | Ya | Ya |
| Identitas data | `id`, `slug`, `knowledgeVersion` | Tidak | Ya |
| Referensi | `sources`, `pages` | Tidak | Ya |

Pertahankan label setiap bagian agar gejala dan peringatan tetap terbaca dalam konteksnya. Pada dataset saat ini, `warnings` bernilai `null` untuk Limfoma dan Batu saluran kemih. Lewati baris kosong saat menyusun teks dan pertahankan `null` di payload.

```ts
function buildDocumentText(d: Disease) {
  return [
    `Penyakit: ${d.name}`,
    `Nama alternatif: ${d.alternateName}`,
    `Deskripsi: ${d.description}`,
    `Gejala umum: ${d.commonSigns}`,
    `Gejala khas: ${d.characteristicSigns}`,
    `Tanda darurat: ${d.emergencySigns}`,
    `Penanganan: ${d.treatment}`,
    `Pencegahan: ${d.prevention}`,
    d.warnings ? `Peringatan: ${d.warnings}` : null,
  ].filter(Boolean).join("\n\n")
}
```

### Urutan full rebuild

1. Validasi seluruh JSON sebelum menulis ke Qdrant. Tolak dataset kosong, ID atau slug ganda, dan field wajib yang tidak valid.
2. Buat teks untuk setiap entri dan hasilkan dense embedding melalui Anvia. Periksa jumlah hasil dan dimensi setiap vektor.
3. Buat collection baru dengan konfigurasi dense dan sparse. Untuk setiap point, kirim vektor dense, objek BM25 berisi teks, dan payload asli.
4. Tunggu upsert selesai. Cocokkan jumlah dan himpunan ID dengan dataset. Angka 50 berlaku untuk versi saat ini. Jalankan satu pencarian hybrid dan satu pengambilan detail.
5. Aktifkan collection hanya jika pemeriksaan berhasil. Jika gagal, pertahankan collection aktif sebelumnya.

**Usulan operasional.** Pakai alias `cat_diseases_active` untuk menunjuk collection seperti `cat_diseases_v001`. Alihkan alias sekaligus setelah validasi dan simpan versi sebelumnya untuk pemulihan. Jika memakai alias, ambil detail dari versi collection yang sama dengan pencarian agar sitasi tidak berubah di tengah percakapan. Jangan menimpa collection dense lama.

## Kontrak dua tool

### 1. `search_diseases`

Nama variabel TypeScript `searchDiseases`. Input hanya `query` berupa teks pengguna yang tidak kosong. Nilai Top-K ditetapkan di konfigurasi. Agent tidak memilih sendiri jumlah hasil.

```json
{
  "query": "Milo dari kemarin nggak mau makan, muntah dua kali, terus tiduran mulu."
}
```

Bentuk parameter query native berikut memakai `denseVector` yang dihasilkan dari `query` yang sama. Ambil hanya enam field dari payload untuk menghemat konteks.

```ts
const request = {
  prefetch: [
    { using: "dense", query: denseVector, limit: ragConfig.prefetch },
    { using: "sparse", query: { text: query, model: "qdrant/bm25" }, limit: ragConfig.prefetch },
  ],
  query: { fusion: "rrf" },
  limit: ragConfig.topK,
  with_payload: [
    "id", "name", "alternateName",
    "commonSigns", "characteristicSigns", "emergencySigns",
  ],
  with_vector: false,
}
```

Kembalikan daftar ringkasan sesuai urutan Qdrant. Ambil nilai langsung dari payload tanpa meringkas ulang lewat LLM. Agent boleh menyimpulkan bahwa tidak ada kandidat yang cukup didukung meskipun lima hasil dikembalikan.

### 2. `get_diseases`

Nama variabel TypeScript `getDiseases`. Contoh ini menunjukkan bentuk input, bukan hasil retrieval dari keluhan di atas.

```json
{ "diseaseIds": [1, 15, 16] }
```

Ambil semua ID terpilih dalam satu permintaan dengan payload lengkap dan tanpa vektor. Kembalikan 14 field asli setiap dokumen. Jangan menghitung embedding lagi. Jika ada ID hilang, laporkan ID tersebut dan jangan mengutipnya. Bedakan gangguan layanan dari hasil pencarian kosong.

## Sitasi dan batas jawaban

Agent menggunakan penanda seperti `[[D1]]`. Backend memeriksa ID terhadap dokumen lengkap yang benar-benar diperoleh dalam percakapan tersebut. Kandidat yang hanya muncul dalam ringkasan belum boleh dikutip.

1. Ambil `sources` dari dokumen yang lolos validasi. Jangan menerima URL buatan model.
2. Hapus URL duplikat sambil mempertahankan hubungan dengan ID penyakit dan `knowledgeVersion`.
3. Tolak penanda yang tidak valid. Jika bukti tidak tersedia, minta detail tambahan atau nyatakan keterbatasan jawaban.
4. Frontend menampilkan nama dan tautan referensi asli. Penanda mengacu ke dokumen penyakit secara keseluruhan. Dataset tidak memetakan setiap klaim ke satu sumber tertentu.

## Evaluasi di Anvia Lens

Gunakan kasus uji Anvia, jalankan dengan `runEvalSuite()` dan laporkan hasilnya ke Lens. Sertakan bukti retrieval aktual pada kasus yang menilai kesesuaian jawaban terhadap dokumen.

| Metrik awal | Pertanyaan evaluasi |
| --- | --- |
| `faithfulness()` | Apakah klaim faktual didukung bukti yang benar-benar diterima agent? |
| `answerRelevancy()` | Apakah jawaban menjawab keluhan dan pertanyaan pengguna? |

Kedua fungsi tersedia di `@anvia/core@1.14.1` yang terpasang di repo ini. `toolCalled()` dan `maxTurns()` tidak diekspor oleh versi tersebut. Jangan membuat pengganti manual. Periksa kembali kompatibilitas paket sebelum menambahkan metrik lain.

Gunakan kasus berbahasa sehari-hari, nama penyakit eksplisit, keluhan ambigu, dan permintaan di luar cakupan dataset. Sertakan kasus saat detail gagal diambil dan saat model mencoba mengutip ID yang tidak tersedia. Skor Lens menilai perilaku agent sesuai metrik yang dipilih. Skor tersebut tidak membuktikan akurasi diagnosis klinis.

## Sebelum implementasi dinyatakan selesai

- [ ] Cocokkan versi Anvia di [package agents](../packages/agents/package.json) dengan paket Qdrant dan pelaporan Lens. Tambahkan validasi konfigurasi yang diperlukan di [environment](../packages/env/src/index.ts).
- [ ] Uji BM25 dan RRF pada server Qdrant aktual dengan teks Indonesia. Periksa dukungan versi dan konfigurasi bahasa sebelum mengunci image Docker.
- [ ] Jalankan rebuild dua kali dan verifikasi perubahan versi tidak menduplikasi point. Pastikan kegagalan ingest tidak memutus akses ke versi aktif.
- [ ] Periksa bahwa ringkasan berisi enam field, detail berisi 14 field, dan referensi berasal dari dokumen yang diambil.
- [ ] Pastikan hasil evaluasi bawaan muncul di Lens.

## Referensi teknis

- [Anvia — Qdrant](https://docs.anvia.dev/packages/qdrant)
- [Anvia — Embeddings](https://docs.anvia.dev/sdk/knowledges/embeddings)
- [Qdrant — Server-side BM25](https://qdrant.tech/documentation/inference/inference-bm25/)
- [Qdrant — Sparse vector search dan IDF](https://qdrant.tech/documentation/search/text-search/sparse-vector-search/)
- [Anvia Lens — Metrik bawaan](https://docs.anvia.dev/lens/evaluations/metrics)
