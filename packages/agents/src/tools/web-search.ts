import {
  tavily,
  webSearch as createWebSearch,
} from "@anvia/extensions/tools/web-search";

import { getAgentContext } from "../lib/context";
import { env } from "@anvia/env";

const provider = tavily({
  apiKey: env.TAVILY_API_KEY,
  searchDepth: "basic",
  topic: "general",
  includeAnswer: false,
});

export const webSearch = createWebSearch({
  // General uses [[W1]] citations. The toolkit default asks for raw URLs.
  instructions: false,
  maxResults: 5,
  maxResultsLimit: 5,

  provider: {
    name: provider.name,

    async search(request) {
      const context = getAgentContext();

      context.signal.throwIfAborted();

      const allowed = await context.allowWebQuery(
        request.query,
      );

      if (!allowed) {
        return {
          results: [],
        };
      }

      context.onActivity?.(
        "Menelusuri web",
      );

      const { results } = await provider.search({
        ...request,
        abortSignal: context.signal,
      });

      return {
        results: results.slice(0, 5).map((result) => {
          const id = `W${++context.webIndex}`;

          context.sources.set(id, {
            id,
            title: result.title,
            urls: [result.url],
          });

          return {
            ...result,
            title: `[[${id}]] ${result.title}`,
          };
        }),
      };
    },
  },
});
