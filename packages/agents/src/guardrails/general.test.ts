import assert from "node:assert/strict";
import { test } from "node:test";
import { Usage } from "@anvia/core";
import { runOutputGuardrails } from "@anvia/core/guardrails";
import { agentContext, type AgentSource } from "../lib/context";
import { generalGuardrails } from "./general";

function check(outputText: string, prompt = "Kucingku hilang", source?: AgentSource) {
  return agentContext.run(
    {
      prompt,
      signal: AbortSignal.timeout(5000),
      userId: "user",
      sessionId: "session",
      sources: source ? new Map([[source.id, source]]) : new Map(),
      diseaseIds: new Set(),
      webIndex: 0,
      allowWebQuery: async () => false,
      cats: {
        findMany() {
          throw new Error("Unexpected database access");
        },
        findFirst() {
          throw new Error("Unexpected database access");
        },
      },
    },
    () =>
      runOutputGuardrails([generalGuardrails], {
        outputText,
        messages: [],
        usage: Usage.empty(),
        run: { agentId: "general", runId: "test" },
      }),
  );
}

const body = "Coba tanyakan ke tetangga dan periksa tempat persembunyian di dekat rumah.";
const offer =
  "Kalau kamu mau, ceritakan kapan terakhir terlihat dan seperti apa ciri kucingmu, supaya aku bisa bantu menyusun informasi yang lebih jelas untuk dibagikan.";
const source = { id: "D1", title: "Referensi", urls: [] };

test("rewrite only removes the separate closing offer", async () => {
  for (const ending of [
    offer,
    "Kalau mau ide lain, tinggal bilang ya!",
    "Aku bisa bantu membuat poster.",
  ]) {
    const result = await check(body + "\r\n\r\n" + ending);
    assert.equal(result.outputText, body);
    assert.equal(result.decisions[0].action, "rewrite");
  }
});

test("remove an inline offer without losing the previous sentence", async () => {
  const previous =
    "Jangan menyerah dalam beberapa hari pertama, karena banyak kucing kembali dalam rentang itu.";
  const ending =
    "Kalau nanti kamu tahu pasti kucing mana yang hilang, aku bisa bantu susun langkah yang lebih spesifik.";
  const answer = body + "\n\n" + previous;
  assert.equal((await check(answer + " " + ending)).outputText, answer);
  assert.equal((await check(body + " " + offer)).outputText, body);
});

test("preserve necessary questions, safety guidance, requested text and standalone answers", async () => {
  for (const text of [
    offer,
    "> " + body + " " + offer,
    body + " Kalau nanti kamu butuh dokter, aku bisa bantu mencari klinik.",
    body + "\n\nKalau kamu mau, aku bisa bantu. Kapan terakhir terlihat?",
    body + "\n\nKalau kamu mau, aku bisa bantu mencari klinik darurat.",
    body + "\n\nAku ikut sedih dan aku bisa bantu membuat poster.",
    body + "\n\nKapan terakhir terlihat?",
    body + "\n\n> Aku bisa bantu membuat poster.",
  ]) {
    assert.equal((await check(text)).outputText, text);
  }
  const draft = body + "\n\n" + offer;
  assert.equal((await check(draft, "Tulis contoh pengumuman")).outputText, draft);
});

test("preserve citations and reject invalid sources before rewriting", async () => {
  const cited = body + " [[D1]]";
  assert.equal((await check(cited + "\n\n" + offer, "Info", source)).outputText, cited);
  const closing = body + "\n\nAku bisa bantu menjelaskan [[D1]].";
  assert.equal((await check(closing, "Info", source)).outputText, closing);
  assert.equal((await check(closing)).blocked, true);
  assert.equal(
    (await check(body + "\n\nKalau mau, aku bisa bantu di https://invalid.test")).blocked,
    true,
  );
  assert.equal((await check(body + "\n\n" + offer, "Info", source)).blocked, true);
});
