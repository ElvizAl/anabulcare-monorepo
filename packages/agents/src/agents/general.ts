import { memoryStore } from "../lib/memory";
import { webSearch } from "../tools/web-search";
import { catTools, createGeneralAgent, diseaseTools } from "./create-general-agent";

export const generalAgent = createGeneralAgent({
  id: "general",
  memory: memoryStore,
  tools: [...diseaseTools, webSearch, ...catTools],
});
