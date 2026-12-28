import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { diseasesSchema } from "../RAG/schema";
import { loadGroupCases, selectEvalGroups } from "./datasets";

test("RAG runs each specialized suite once, including in eval:all", () => {
  const suites = ["rag-faithfulness", "rag-answer"];
  assert.deepEqual(selectEvalGroups("rag"), suites);
  for (const suite of suites) assert.deepEqual(selectEvalGroups(suite), [suite]);
  assert.deepEqual(selectEvalGroups("all"), ["general", ...suites, "boundary", "memory"]);
});

test("RAG questions are unique and both suites cover all 50 diseases", async () => {
  const file = new URL("../RAG/data/diseases.json", import.meta.url);
  const diseases = diseasesSchema.parse(JSON.parse(await readFile(file, "utf8")));
  const faith = await loadGroupCases("rag-faithfulness");
  const answer = await loadGroupCases("rag-answer");
  assert.equal(faith.length, 50);
  assert.equal(answer.length, 50);
  const all = [...faith, ...answer];
  assert.equal(new Set(all.map((item) => item.id)).size, 100);
  assert.equal(new Set(all.map((item) => item.input.trim().toLowerCase())).size, 100);

  for (const disease of diseases) {
    const id = String(disease.id).padStart(3, "0");
    assert.ok(answer.some((item) => item.id === `rag-${id}`));
    const item = faith.find((entry) => entry.id === `rag-faithfulness-${id}`);
    assert.equal(item?.metadata?.diseaseId, disease.id);
    const section = item?.metadata?.section;
    assert.ok(typeof section === "string" && String(disease[section] ?? "").trim(), item?.id);
  }
});
