import { createTool } from "@anvia/core";
import { z } from "zod";

import {
  getDiseasesByIds,
} from "../RAG/retrieval";

export const getDiseases = createTool({
  name: "get_diseases",

  description: `
    Retrieve complete disease documents by IDs
    returned from search_diseases.

    Use this tool to examine relevant candidates,
    compare evidence, and obtain references.
  `,

  inputSchema: z.object({
    diseaseIds: z
      .array(z.number().int().positive())
      .min(1)
      .max(5),
  }),

  handler: async ({ diseaseIds }) => {
    return getDiseasesByIds(diseaseIds);
  },
});