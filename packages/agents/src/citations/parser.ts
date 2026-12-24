import type { AgentSource } from "../lib/context";

export type Citation = AgentSource & {
  index: number;
};

export function parseCitations(
  text: string,
  sources: Map<string, AgentSource>,
) {
  const citations: Citation[] = [];

  let invalid = false;

  const content = text.replace(
    /\[\[([DW][1-9]\d*)\]\]/g,
    (_, id: string) => {
      const source = sources.get(id);

      if (!source) {
        invalid = true;
        return "";
      }

      let citation = citations.find(
        (item) => item.id === id,
      );

      if (!citation) {
        citation = {
          ...source,
          index: citations.length + 1,
        };

        citations.push(citation);
      }

      return `[${citation.index}]`;
    },
  );

  if (
    invalid ||
    content.includes("[[") ||
    content.includes("]]")
  ) {
    return null;
  }

  if (sources.size > 0 && citations.length === 0) {
    return null;
  }

  return {
    content,
    citations,
  };
}