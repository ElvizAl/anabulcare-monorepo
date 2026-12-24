export const ragConfig = {
  collectionName: "cat_diseases",

  embedding: {
    model: "text-embedding-3-small",
    dimensions: 1536,
  },

  sparse: {
    model: "qdrant/bm25",
  },

  retrieval: {
    denseLimit: 10,
    sparseLimit: 10,
    topK: 5,
    fusion: "rrf",
  },
} as const;