import { embedText } from "@anvia/core/embeddings";

import { embeddingModel } from "../lib/embedding";
import { client } from "../lib/qdrant";

import { ragConfig } from "./config";

import {
  diseaseSchema,
  diseaseSummarySchema,
} from "./schema";

export async function searchDiseaseCandidates(
  query: string,
) {
  const qdrant = await client;

  const { embedding } = await embedText({
    model: embeddingModel,
    text: query,
  });

  const { points } = await qdrant.query(
    ragConfig.collectionName,
    {
      prefetch: [
        {
          query: embedding.vector,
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

      limit: ragConfig.retrieval.topK,

      with_payload: [
        "id",
        "name",
        "alternateName",
        "commonSigns",
        "characteristicSigns",
        "emergencySigns",
      ],

      with_vector: false,
    },
  );

  return points.map((point) =>
    diseaseSummarySchema.parse(point.payload),
  );
}

export async function getDiseasesByIds(
  diseaseIds: number[],
) {
  const qdrant = await client;

  const ids = [...new Set(diseaseIds)];

  const points = await qdrant.retrieve(
    ragConfig.collectionName,
    {
      ids,
      with_payload: true,
      with_vector: false,
    },
  );

  const diseases = new Map(
    points.map((point) => [
      point.id,
      diseaseSchema.parse(point.payload),
    ] as const),
  );

  return ids.flatMap((id) => {
    const disease = diseases.get(id);

    return disease ? [disease] : [];
  });
}