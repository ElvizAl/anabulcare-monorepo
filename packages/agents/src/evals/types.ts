import type { EvalTraceRef } from "@anvia/core/evals";

export type EvalGroup =
  | "general"
  | "rag"
  | "rag-faithfulness"
  | "rag-answer"
  | "boundary"
  | "memory";

export type EvalTurn = {
  role: "user" | "assistant";
  content: string;
};

export type EvalOutput = {
  trace?: EvalTraceRef;
  text: string;
  retrievalContext: string[];
  toolCalls: string[];
  selectedCat?: { name: string; breed?: string | null; weight?: number | null };
  turns: EvalTurn[];
};
