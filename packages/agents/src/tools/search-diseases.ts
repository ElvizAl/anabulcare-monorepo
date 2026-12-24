import { createTool } from "@anvia/core";
import { z } from "zod";

import { getAgentContext } from "../lib/context";
import { searchDiseaseCandidates } from "../RAG/retrieval";

export const searchDiseases = createTool({
  name: "search_diseases",

  description: `
    Search the feline disease knowledge base
    using the original user complaint.

    Returns up to five clinical summaries.

    Use get_diseases to retrieve complete documents.
  `,

  inputSchema: z.object({
    query: z.string().min(1).max(4000).describe(
      "The user's original message without rewriting.",
    ),
  }),

  handler: async ({ query }) => {
    const context = getAgentContext();

    context.signal.throwIfAborted();

    if (query !== context.prompt) {
      return {
        error: "Use the original user message.",
      };
    }

    context.onActivity?.(
      "Mencari informasi penyakit",
    );

    const diseases =
      await searchDiseaseCandidates(query);

    for (const disease of diseases) {
      context.diseaseIds.add(disease.id);
    }

    return diseases;
  },
});