import { fileURLToPath } from "node:url";
import { runEvalCli } from "@anvia/core/evals";
import { evalPrisma } from "@anvia/db/eval";
import { lens } from "../lib/lens";
import { evalMemory } from "./agents";
import { loadGroupCases, selectEvalGroups } from "./datasets";
import { judgeModel } from "./judge";
import { createMetrics } from "./metrics";
import { evaluateGeneralAgent } from "./target";
import type { EvalOutput } from "./types";

try {
  const metrics = createMetrics(judgeModel);
  const [requested = "general", ...argv] = process.argv.slice(2);
  const selected = selectEvalGroups(requested);

  await evalMemory.validate();

  for (const group of selected) {
    const cases = await loadGroupCases(group);

    await runEvalCli<string, EvalOutput>({
      name: `anabulcare-${group}`,
      run: { datasetName: `general-${group}`, datasetVersion: group === "general" ? "2" : "1" },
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
