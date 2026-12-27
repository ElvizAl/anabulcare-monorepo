import { fileURLToPath } from "node:url";
import { loadEvalCases, runEvalCli } from "@anvia/core/evals";
import { evalPrisma } from "@anvia/db/eval";
import { lens } from "../lib/lens";
import { evalMemory } from "./agents";
import { judgeModel } from "./judge";
import { createMetrics } from "./metrics";
import { evaluateGeneralAgent } from "./target";
import type { EvalGroup, EvalOutput } from "./types";

try {
  const metrics = createMetrics(judgeModel);
  const groups: EvalGroup[] = [
    "general",
    "rag",
    "rag-faithfulness",
    "rag-answer",
    "boundary",
    "memory",
  ];
  const [requested = "general", ...argv] = process.argv.slice(2);
  const selected = groups.filter((group) => requested === "all" || requested === group);
  if (!selected.length) {
    throw new Error("Choose general, rag, rag-faithfulness, rag-answer, boundary, memory or all");
  }

  await evalMemory.validate();

  for (const group of selected) {
    const datasetGroup = group.startsWith("rag-") ? "rag" : group;
    const file = new URL(
      datasetGroup === "rag" ? "./datasets/rag.json" : "./datasets/general.json",
      import.meta.url,
    );
    const dataset = await loadEvalCases<string>(fileURLToPath(file));
    const cases = dataset.filter((item) => item.metadata?.group === datasetGroup);
    if (!cases.length) throw new Error("No cases for " + group);

    await runEvalCli<string, EvalOutput>({
      name: `anabulcare-${group}`,
      run: {
        datasetName: `general-${datasetGroup}`,
        datasetVersion: datasetGroup === "general" ? "2" : "1",
      },
      cases,
      target: evaluateGeneralAgent,
      metrics: metrics[group],
      reporters: [
        lens.evalReporter<string, EvalOutput>({
          includePayloads: false,
          publishInvalid: true,
          onMissingTrace: "emit",
        }),
      ],
      reporterErrorPolicy: "throw",
      concurrency: 1,
      metricConcurrency: 1,
      caseTimeoutMs: 180_000,
      savePath: fileURLToPath(new URL(`../../eval-results/${group}.json`, import.meta.url)),
      exitCode: true,
      argv,
    });
  }
} finally {
  try {
    await lens.flush();
  } finally {
    await Promise.all([lens.close(), evalPrisma.$disconnect()]);
  }
}
