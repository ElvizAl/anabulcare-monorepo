import type { VectorSearchRequest, VectorStore } from "@anvia/core/vector-store";

import { getAgentContext } from "../lib/context";
import { client } from "../lib/qdrant";

import { ragConfig } from "./config";
import { searchDiseaseCandidates } from "./retrieval";
import type { DiseaseSummary } from "./schema";

export const diseaseVectorStore: VectorStore<DiseaseSummary> = {
  ensure() {
    return this.validate();
  },

  async validate() {
    const qdrant = await client;
    await qdrant.getCollection(ragConfig.collectionName);
  },

  async upsert() {
    throw new Error("Disease search is read-only. Use the ingest script to update documents.");
  },

  search(request: VectorSearchRequest) {
    return searchDiseaseCandidates(getAgentContext().prompt, request);
  },
};
