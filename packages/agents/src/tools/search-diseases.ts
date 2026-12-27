import { createVectorSearchTool } from "@anvia/core/vector-store";

import { anviaDenseEmbeddingModel, bm25VectorStore } from "../RAG/anvia-bm25-store";
import type { DiseaseSummary } from "../RAG/schema";

export const searchDiseases = createVectorSearchTool<
  DiseaseSummary,
  Record<string, string | number | boolean | null>
>({
  name: "search_diseases",

  description: `
    Search the feline disease knowledge base
    using the original user complaint.

    Returns up to five clinical summaries.

    Use get_diseases to retrieve complete documents.
  `,

  store: bm25VectorStore,
  model: anviaDenseEmbeddingModel,
  topK: 5,
});
