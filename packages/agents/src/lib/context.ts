import { AsyncLocalStorage } from "node:async_hooks";

export type AgentSource = {
  id: string;
  title: string;
  urls: string[];
};

export type AgentContext = {
  selectedCatId?: string | null;
  userId: string;
  sessionId: string;
  prompt: string;
  signal: AbortSignal;

  diseaseIds: Set<number>;
  sources: Map<string, AgentSource>;

  webIndex: number;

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
