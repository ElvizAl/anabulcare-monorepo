export const ragConfig = {
  collection: "cat_diseases_active",
  embedding: {
    model: "text-embedding-3-small",
    dimensions: 1536,
  },
  prefetch: 10,
  topK: 5,
} as const;
