import { Agent, type AgentOptions } from "@anvia/core";
import { evalPrisma } from "@anvia/db/eval";
import { PrismaMemoryStore } from "@anvia/memory-prisma";

import { model } from "../lib/model";
import { lens } from "../lib/lens";

import { generalInstructions } from "../instructions/general";
import { generalGuardrails } from "../guardrails/general";

import { searchDiseases } from "../tools/search-diseases";
import { getDiseases } from "../tools/get-diseases";
import { listCats } from "../tools/list-cats";
import { getCatProfile } from "../tools/get-cat-profile";

export const evalMemory = new PrismaMemoryStore({ client: evalPrisma });

const options = {
  id: "general-evaluation",

  model,

  observability: {
    observers: { lens: lens.observer({ captureMode: "safe" }) },
    primaryTrace: "lens",
  },

  instructions: generalInstructions,

  tools: [searchDiseases, getDiseases],

  guardrails: generalGuardrails,

  maxTurns: 8,

  maxTokens: 2048,

  memory: {
    store: evalMemory,
    savePolicy: "turn",
  },
} satisfies AgentOptions;

export const evalAgent = new Agent(options);

export const generalEvalAgent = new Agent({
  ...options,
  tools: [...options.tools, listCats, getCatProfile],
});
