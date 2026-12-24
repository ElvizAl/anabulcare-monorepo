import { env } from "@anvia/env/rag";
import { OpenAIClient } from "@anvia/openai";
import { ragConfig } from "../RAG/config";

export const embeddingModel = new OpenAIClient({
  apiKey: env.SUMOPOD_API_KEY,
  baseUrl: env.SUMOPOD_BASE_URL,
}).embeddingModel({
  modelId: ragConfig.embedding.model,
  dimensions: ragConfig.embedding.dimensions,
});
