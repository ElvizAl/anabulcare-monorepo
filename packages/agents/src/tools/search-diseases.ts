import { createTool } from "@anvia/core";
import { z } from "zod";

import {
  searchDiseaseCandidates,
} from "../RAG/retrieval";

export const searchDiseases = createTool({
  name: "search_diseases",

  description: `
    Search the feline disease knowledge base
    using the user's original complaint.

    Preserve reported symptoms and negations.
    Do not rewrite the query or invent symptoms.

    Returns up to five disease candidates
    with clinical summaries.
  `,

  inputSchema: z.object({
    query: z.string().min(1).max(4000),
  }),

  handler: async ({ query }) => {
    return searchDiseaseCandidates(query);
  },
});