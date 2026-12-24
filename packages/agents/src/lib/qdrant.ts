import { env } from "@anvia/env/rag";
import { QdrantVectorClient } from "@anvia/qdrant";
import type { QdrantClient } from "@qdrant/js-client-rest";

export const qdrant = new QdrantVectorClient({
  url: env.QDRANT_URL,
});

export const client =
  qdrant.nativeClient() as Promise<QdrantClient>;