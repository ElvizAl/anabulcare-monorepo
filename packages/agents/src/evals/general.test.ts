import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Usage,
  type CompletionModel,
  type JsonObject,
  type JsonValue,
  type Message,
} from "@anvia/core";

import { readGeneralTools } from "./cats";
import { createMetrics } from "./metrics";

const yes = { verdict: "yes", reason: "Sesuai" };
const valid = { verdicts: [yes, yes, yes, yes] };

async function evaluateProfile(weight: number | null | undefined, ...submissions: JsonObject[]) {
  let attempts = 0;
  let judgeInput = "";
  const model: CompletionModel = {
    provider: "test",
    modelId: "offline",
    capabilities: {
      tools: true,
      toolChoice: true,
      streaming: false,
      imageInput: false,
      documentInput: false,
      outputSchema: false,
      reasoning: false,
    },
    async completion(request) {
      const input = submissions[attempts++];
      assert.ok(input);
      if (attempts === 1) judgeInput = JSON.stringify(request.chatHistory);
      return {
        choice: [{ type: "tool-call", toolName: "submit", toolCallId: "test", input }],
        usage: Usage.empty(),
        rawResponse: null,
      };
    },
  };
  const metric = createMetrics(model).general.find((item) => item.name === "prompt_alignment");
  assert.ok(metric);
  const result = await metric.evaluate({
    suiteName: "general",
    case: { id: "test", input: "Kucingku hilang" },
    output: {
      text: "Aku ikut sedih.",
      selectedCat: { name: "Bolu", weight },
      turns: [],
      toolCalls: ["list_cats"],
      retrievalContext: [],
    },
    signal: AbortSignal.timeout(10_000),
  });
  return { result, attempts, judgeInput };
}

function evaluate(...submissions: JsonObject[]) {
  return evaluateProfile(undefined, ...submissions);
}

test("judge receives the weight unit only for a recorded weight", async () => {
  const { judgeInput } = await evaluateProfile(4.2, valid);
  assert.match(judgeInput, /Bolu/);
  assert.match(judgeInput, /4\.2.*weightUnit.*kg/);
  for (const weight of [null, undefined]) {
    const missing = await evaluateProfile(weight, valid);
    assert.doesNotMatch(missing.judgeInput, /weightUnit/);
  }
});

test("native prompt alignment fails at 3/4 and requests a reason", async () => {
  const { result, attempts } = await evaluate(
    { verdicts: [yes, yes, yes, { verdict: "no", reason: "Terlalu panjang" }] },
    { reason: "Terlalu panjang" },
  );
  assert.equal(attempts, 2);
  assert.equal(result.outcome, "fail");
  assert.equal(result.score, 0.75);
  assert.equal(result.comment, "Terlalu panjang");
});

test("native prompt alignment rejects a wrong verdict count after extraction", async () => {
  for (const verdicts of [
    [yes, yes, yes],
    [...valid.verdicts, yes],
  ]) {
    const { result, attempts } = await evaluate({ verdicts });
    assert.equal(attempts, 1);
    assert.equal(result.outcome, "invalid");
  }
});

test("native prompt alignment retries malformed submissions up to twice", async () => {
  const pass = await evaluate(valid);
  assert.equal(pass.attempts, 1);
  assert.equal(pass.result.score, 1);
  assert.equal(pass.result.outcome, "pass");
  const recovered = await evaluate({}, {}, valid);
  assert.equal(recovered.attempts, 3);
  assert.equal(recovered.result.outcome, "pass");
  const invalid = await evaluate({}, {}, {});
  assert.equal(invalid.attempts, 3);
  assert.equal(invalid.result.outcome, "invalid");
});

function tool(toolName: string, value: JsonValue): Message {
  return {
    role: "tool",
    content: [
      { type: "tool-result", toolCallId: toolName, toolName, output: { type: "json", value } },
    ],
  };
}

test("selected profile evidence excludes other cats, IDs and medical history", () => {
  const cat = { id: "selected", name: "Bolu", selected: true };
  const other = { id: "other", name: "Mochi", selected: false };
  const list = tool("list_cats", [other, cat]);
  assert.deepEqual(readGeneralTools([list], cat.id).selectedCat, { name: "Bolu" });
  const profile = { ...cat, breed: "Domestik", weight: 4.2, medicalHistory: "private" };
  const result = readGeneralTools([list, tool("get_cat_profile", profile)], cat.id);
  assert.deepEqual(result.selectedCat, { name: "Bolu", breed: "Domestik", weight: 4.2 });
  const wrong = tool("get_cat_profile", { ...profile, ...other });
  assert.deepEqual(readGeneralTools([list, wrong], cat.id), {
    toolCalls: ["list_cats", "get_cat_profile:invalid"],
    selectedCat: { name: "Bolu" },
  });
});
