import { AsyncLocalStorage } from "node:async_hooks";
import type { EmbeddingModel } from "@anvia/core/embeddings";
import type {
  VectorSearchRequest,
  VectorSearchResult,
  VectorStore,
} from "@anvia/core/vector-store";

import { embeddingModel } from "../lib/embedding";
import { getAgentContext } from "../lib/context";
import { searchDiseaseCandidates } from "./retrieval";
import type { DiseaseSummary } from "./schema";

const activeQuery = new AsyncLocalStorage<string>();

export const anviaDenseEmbeddingModel: EmbeddingModel = {
  provider: embeddingModel.provider,
  modelId: embeddingModel.modelId,
  dimensions: embeddingModel.dimensions,
  maxBatchSize: embeddingModel.maxBatchSize,
  embedTexts: (texts, options) =>
    activeQuery.run(texts[0] ?? "", () => embeddingModel.embedTexts(texts, options)),
};

export const bm25VectorStore: VectorStore<
  DiseaseSummary,
  Record<string, string | number | boolean | null>
> = {
  ensure: async () => {},
  validate: async () => {},
  upsert: async () => {},
  search: async (request: VectorSearchRequest) => {
    const query = activeQuery.getStore();
    if (!query) throw new Error("Search query context is unavailable");

    const context = getAgentContext();
    context.signal.throwIfAborted();
    if (query !== context.prompt) {
      throw new Error("Use the original user message.");
    }
    context.onActivity?.("Mencari informasi penyakit");

    const diseases = await searchDiseaseCandidates(query, request.vector);
    for (const disease of diseases) context.diseaseIds.add(disease.id);

    return diseases.map((disease, index): VectorSearchResult<DiseaseSummary> => ({
      id: String(disease.id),
      score: 1 - index / Math.max(diseases.length, 1),
      document: disease,
    }));
  },
};
