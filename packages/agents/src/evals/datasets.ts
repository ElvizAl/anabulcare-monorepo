import { fileURLToPath } from "node:url";
import { loadEvalCases } from "@anvia/core/evals";
import type { EvalGroup } from "./types";

const ragGroups: EvalGroup[] = ["rag-faithfulness", "rag-answer"];
const groups: EvalGroup[] = ["general", ...ragGroups, "boundary", "memory"];

export function selectEvalGroups(requested: string) {
  if (requested === "all") return groups;
  if (requested === "rag") return ragGroups;
  const group = groups.find((name) => name === requested);
  if (!group) throw new Error(`Choose rag, ${groups.join(", ")} or all`);
  return [group];
}

export async function loadGroupCases(group: EvalGroup) {
  const rag = ragGroups.includes(group);
  const file = new URL(`./datasets/${rag ? group : "general"}.json`, import.meta.url);
  const dataset = await loadEvalCases<string>(fileURLToPath(file));
  // Both RAG suites use the same retrieval checks in the agent target.
  const cases = dataset.filter((item) => item.metadata?.group === (rag ? "rag" : group));
  if (!cases.length) throw new Error("No cases for " + group);
  return cases;
}
