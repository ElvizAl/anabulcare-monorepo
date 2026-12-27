import { createTool } from "@anvia/core";
import { z } from "zod";

import { getAgentContext } from "../lib/context";
import { buildDocumentText } from "../RAG/document";
import { getDiseasesByIds } from "../RAG/retrieval";

export const getDiseases = createTool({
  name: "get_diseases",

  description: `
    Retrieve complete disease documents
    using previously retrieved disease IDs.

    Use the returned citation identifiers
    when referencing disease information.
  `,

  inputSchema: z.object({
    diseaseIds: z
      .array(z.number().int().positive())
      .min(1)
      .max(5),
  }),

  handler: async ({ diseaseIds }) => {
    const context = getAgentContext();

    context.signal.throwIfAborted();

    const ids = [...new Set(diseaseIds)];

    const valid = ids.every((id) =>
      context.diseaseIds.has(id),
    );

    if (!valid) {
      return {
        error: "Search for disease candidates first.",
      };
    }

    context.onActivity?.(
      "Membaca referensi penyakit",
    );

    const diseases = await getDiseasesByIds(ids);

    context.retrievalContext?.push(
      ...diseases.map(buildDocumentText),
    );

    return diseases.map((disease) => {
      const id = `D${disease.id}`;

      const urls = disease.sources
        .map((source) =>
          typeof source === "string"
            ? source
            : source.url,
        )
        .filter(
          (url): url is string =>
            typeof url === "string" &&
            /^https?:\/\//i.test(url),
        );

      if (urls.length) {
        context.sources.set(id, {
          id,
          title: disease.name,
          urls: [...new Set(urls)],
        });
      }

      return {
        ...disease,
        citation: urls.length ? `[[${id}]]` : null,
      };
    });
  },
});
