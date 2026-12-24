import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { embedDocuments } from "@anvia/core/embeddings";

import { embeddingModel } from "../src/lib/embedding";
import { client } from "../src/lib/qdrant";

import { ragConfig } from "../src/RAG/config";
import { buildDocumentText } from "../src/RAG/document";
import { diseasesSchema } from "../src/RAG/schema";

async function ingest() {
  const qdrant = await client;

  const file = new URL(
    "../src/RAG/data/diseases.json",
    import.meta.url,
  );

  const raw = await readFile(file, "utf8");

  const diseases = diseasesSchema.parse(
    JSON.parse(raw),
  );

  const alias = ragConfig.collectionName;
  const collection = `${alias}_${randomUUID()}`;

  const { aliases } = await qdrant.getAliases();

  const previous = aliases.find(
    (item) => item.alias_name === alias,
  );

  const { collections } = await qdrant.getCollections();

  if (collections.some((item) => item.name === alias)) {
    throw new Error(
      `${alias} sudah digunakan sebagai nama collection`,
    );
  }

  console.log(`Loaded ${diseases.length} diseases`);

  console.log("Generating embeddings...");

  const { documents } = await embedDocuments({
    model: embeddingModel,
    documents: diseases,
    id: (disease) => String(disease.id),
    content: buildDocumentText,
  });

  const points = documents.map(
    ({ document, embeddings }) => {
      const embedding = embeddings[0];

      if (!embedding) {
        throw new Error(
          `Missing embedding for ${document.name}`,
        );
      }

      if (
        embedding.vector.length !==
        ragConfig.embedding.dimensions
      ) {
        throw new Error(
          `Invalid embedding dimension for ${document.name}`,
        );
      }

      return {
        id: document.id,

        vector: {
          dense: embedding.vector,

          sparse: {
            text: embedding.document,
            model: ragConfig.sparse.model,
          },
        },

        payload: document,
      };
    },
  );

  console.log("Creating collection...");

  await qdrant.createCollection(collection, {
    vectors: {
      dense: {
        size: ragConfig.embedding.dimensions,
        distance: "Cosine",
      },
    },

    sparse_vectors: {
      sparse: {
        modifier: "idf",
      },
    },
  });

  console.log("Uploading documents...");

  await qdrant.upsert(collection, {
    wait: true,
    points,
  });

  const { count } = await qdrant.count(collection, {
    exact: true,
  });

  if (count !== diseases.length) {
    throw new Error(
      `Expected ${diseases.length} documents, received ${count}`,
    );
  }

  await qdrant.updateCollectionAliases({
    actions: [
      ...(previous
        ? [
            {
              delete_alias: {
                alias_name: alias,
              },
            },
          ]
        : []),

      {
        create_alias: {
          collection_name: collection,
          alias_name: alias,
        },
      },
    ],
  });

  console.log(`Successfully indexed ${count} diseases`);
  console.log(`Collection: ${collection}`);
  console.log(`Alias: ${alias}`);
}

ingest().catch((error) => {
  console.error("Ingestion failed:", error);

  process.exitCode = 1;
});