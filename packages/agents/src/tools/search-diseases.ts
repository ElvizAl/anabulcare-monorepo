import { createVectorSearchTool } from "@anvia/core/vector-store";

import { getAgentContext } from "../lib/context";
import { embeddingModel } from "../lib/embedding";
import { ragConfig } from "../RAG/config";
import { diseaseVectorStore } from "../RAG/vector-store";

const vectorSearch = createVectorSearchTool({
  name: "search_diseases",
  description: `
    Search the feline disease knowledge base
    using the original user complaint.

    Returns up to five clinical summaries.

    Use get_diseases to retrieve complete documents.
  `,
  store: diseaseVectorStore,
  model: embeddingModel,
  topK: ragConfig.retrieval.topK,
});

export const searchDiseases: typeof vectorSearch = {
  ...vectorSearch,

  async call(input, options) {
    const context = getAgentContext();
    const abortSignal = options?.abortSignal
      ? AbortSignal.any([context.signal, options.abortSignal])
      : context.signal;

    abortSignal.throwIfAborted();

    if (input.query !== context.prompt || input.query.length > 4000) {
      throw new Error("Use the original user message, up to 4000 characters.");
    }

    context.onActivity?.("Mencari informasi penyakit");

    const results = await vectorSearch.call(input, { ...options, abortSignal });
    abortSignal.throwIfAborted();

    for (const { document } of results) {
      context.diseaseIds.add(document.id);
    }

    return results;
  },
};
