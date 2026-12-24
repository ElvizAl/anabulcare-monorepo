import { env } from "@anvia/env/rag";
import { QdrantVectorClient } from "@anvia/qdrant";

export const qdrant = new QdrantVectorClient({
  url: env.QDRANT_URL,
});
