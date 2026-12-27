import { AsyncLocalStorage } from "node:async_hooks";
import type { prisma } from "@anvia/db";

export type AgentSource = {
  id: string;
  title: string;
  urls: string[];
};

export type AgentContext = {
  userId: string;
  cats: Pick<typeof prisma.cat, "findMany" | "findFirst">;
  selectedCatId?: string | null;
  sessionId: string;
  prompt: string;
  signal: AbortSignal;

  diseaseIds: Set<number>;
  sources: Map<string, AgentSource>;

  webIndex: number;

  retrievalContext?: string[];

  onActivity?: (message: string) => void;

  allowWebQuery: (query: string) => Promise<boolean>;
};

export const agentContext =
  new AsyncLocalStorage<AgentContext>();

export function getAgentContext() {
  const context = agentContext.getStore();

  if (!context) {
    throw new Error("Agent context is unavailable");
  }

  return context;
}
