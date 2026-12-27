import { evalPrisma } from "@anvia/db/eval";
import { PrismaMemoryStore } from "@anvia/memory-prisma";

import { catTools, createGeneralAgent, diseaseTools } from "../agents/create-general-agent";
import { lens } from "../lib/lens";

export const evalMemory = new PrismaMemoryStore({ client: evalPrisma });

const options = {
  id: "general-evaluation",
  memory: evalMemory,
  observability: {
    observers: { lens: lens.observer({ captureMode: "safe" }) },
    primaryTrace: "lens",
  },
};

export const evalAgent = createGeneralAgent({
  ...options,
  tools: diseaseTools,
});

export const generalEvalAgent = createGeneralAgent({
  ...options,
  tools: [...diseaseTools, ...catTools],
});
