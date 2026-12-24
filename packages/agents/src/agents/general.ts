import { Agent } from "@anvia/core";

import { model } from "../lib/model";
import { memoryStore } from "../lib/memory";
import { compactor } from "../lib/compaction";

import { generalInstructions } from "../instructions/general";
import { generalGuardrails } from "../guardrails/general";

import { searchDiseases } from "../tools/search-diseases";
import { getDiseases } from "../tools/get-diseases";
import { webSearch } from "../tools/web-search";
import { listCats } from "../tools/list-cats";
import { getCatProfile } from "../tools/get-cat-profile";

export const generalAgent = new Agent({
  id: "general",

  name: "AnabulCare",

  model,

  instructions: generalInstructions,

  tools: [
    searchDiseases,
    getDiseases,
    webSearch,
    listCats,
    getCatProfile,
  ],

  guardrails: generalGuardrails,

  maxTurns: 8,

  maxTokens: 2048,

  memory: {
    store: memoryStore,

    savePolicy: "turn",

    compaction: {
      trigger: {
        afterTokens: 32_000,
      },

      retention: {
        recentTurns: 5,
        recentToolTurns: 2,
      },

      compactor,
    },
  },
});