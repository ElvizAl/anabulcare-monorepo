import type { VectorSearchRequest, VectorSearchResult } from "@anvia/core/vector-store";

import { client } from "../lib/qdrant";

import { ragConfig } from "./config";

import { diseaseSchema, diseaseSummarySchema, type DiseaseSummary } from "./schema";

export async function searchDiseaseCandidates(query: string, request: VectorSearchRequest) {
  const qdrant = await client;
  request.abortSignal?.throwIfAborted();

  const { points } = await qdrant.query(ragConfig.collectionName, {
    prefetch: [
      {
        query: request.vector,
        using: "dense",
        limit: ragConfig.retrieval.denseLimit,
      },

      {
        query: {
          text: query,
          model: ragConfig.sparse.model,
        },

        using: "sparse",
        limit: ragConfig.retrieval.sparseLimit,
      },
    ],

    query: {
      fusion: ragConfig.retrieval.fusion,
    },

    limit: Math.min(request.topK, ragConfig.retrieval.topK),

    with_payload: [
      "id",
      "name",
      "alternateName",
      "commonSigns",
      "characteristicSigns",
      "emergencySigns",
    ],

    with_vector: false,
  });

  request.abortSignal?.throwIfAborted();

  return points.map((point): VectorSearchResult<DiseaseSummary> => {
    const document = diseaseSummarySchema.parse(point.payload);
    return {
      id: String(document.id),
      score: point.score,
      document,
    };
  });
}

export async function getDiseasesByIds(diseaseIds: number[]) {
  const qdrant = await client;

  const ids = [...new Set(diseaseIds)];

  const points = await qdrant.retrieve(ragConfig.collectionName, {
    ids,
    with_payload: true,
    with_vector: false,
  });

  const diseases = new Map(
    points.map((point) => [point.id, diseaseSchema.parse(point.payload)] as const),
  );

  return ids.flatMap((id) => {
    const disease = diseases.get(id);

    return disease ? [disease] : [];
  });
}
