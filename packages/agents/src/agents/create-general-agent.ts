import { Agent, type AgentOptions, type MemoryStore } from "@anvia/core";

import { generalGuardrails } from "../guardrails/general";
import { generalInstructions } from "../instructions/general";
import { compactor } from "../lib/compaction";
import { model } from "../lib/model";
import { getCatProfile } from "../tools/get-cat-profile";
import { getDiseases } from "../tools/get-diseases";
import { listCats } from "../tools/list-cats";
import { searchDiseases } from "../tools/search-diseases";

export const diseaseTools = [searchDiseases, getDiseases] as const;
export const catTools = [listCats, getCatProfile] as const;

type GeneralAgentOptions = {
  id: string;
  memory: MemoryStore;
  tools: NonNullable<AgentOptions["tools"]>;
  observability?: AgentOptions["observability"];
};

export const createGeneralAgent = ({ id, memory, tools, observability }: GeneralAgentOptions) =>
  new Agent({
    id,
    name: "AnabulCare",
    model,
    instructions: generalInstructions,
    tools,
    guardrails: generalGuardrails,
    observability,
    retries: {
      maxAttempts: 3,
      initialDelayMs: 500,
      maxDelayMs: 3000,
    },
    maxTurns: 8,
    maxTokens: 2048,
    memory: {
      store: memory,
      savePolicy: "turn",
      compaction: {
        trigger: { afterTokens: 32_000 },
        retention: { recentTurns: 5, recentToolTurns: 2 },
        compactor,
      },
    },
  });
