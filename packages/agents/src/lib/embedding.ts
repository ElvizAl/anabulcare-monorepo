import { createOpenAICompatible } from '@anvia/openai'

import { ragConfig } from "../RAG/config";
import { env } from '@anvia/env/rag';

const sumopod = createOpenAICompatible({
  name: "sumopod",
  baseUrl: env.SUMOPOD_BASE_URL,
  apiKey: env.SUMOPOD_API_KEY
});

export const embeddingModel = sumopod.embedding(
  ragConfig.embedding.model,
  {
    dimensions: ragConfig.embedding.dimensions,
  },
);