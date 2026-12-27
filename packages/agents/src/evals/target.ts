import { randomUUID } from "node:crypto";
import { agentEvalTarget, type EvalTarget } from "@anvia/core/evals";
import { evalPrisma } from "@anvia/db/eval";
import { evalAgent, generalEvalAgent } from "./agents";
import { prepareEvalCats, readGeneralTools } from "./cats";
import { agentContext } from "../lib/context";
import type { EvalOutput, EvalTurn } from "./types";

export const evaluateGeneralAgent: EvalTarget<string, EvalOutput> = async (
  input,
  testCase,
  context,
) => {
  const general = testCase.metadata?.group === "general";
  const evalUserId = process.env.EVAL_USER_ID?.trim() || "eval-user";
  const userId = general ? `${evalUserId}:general` : evalUserId;
  const selectedCatId = general ? await prepareEvalCats(userId, evalPrisma) : undefined;
  const sessionId = randomUUID();
  const signal = context?.signal ?? AbortSignal.timeout(180_000);
  const turns: EvalTurn[] = [];
  const toolCalls: string[] = [];
  let selectedCat: EvalOutput["selectedCat"];
  const retrievalContext: string[] = [];
  const previous = testCase.metadata?.previousMessages ?? [];
  if (!Array.isArray(previous) || !previous.every((value) => typeof value === "string")) {
    throw new Error("Invalid previousMessages for " + testCase.id);
  }

  const target = agentEvalTarget({
    agent: general ? generalEvalAgent : evalAgent,
    request: ({ input: prompt }) => ({ prompt, session: { userId, sessionId } }),
  });

  let text = "";
  let trace: EvalOutput["trace"];
  for (const prompt of [...previous, input]) {
    const response = await agentContext.run(
      {
        userId,
        cats: evalPrisma.cat,
        selectedCatId,
        sessionId,
        prompt,
        signal,
        sources: new Map(),
        diseaseIds: new Set(),
        webIndex: 0,
        retrievalContext,
        allowWebQuery: async () => false,
      },
      () => target(prompt, testCase, { ...context, signal }),
    );
    text = response.output;
    if (selectedCatId) {
      const evidence = readGeneralTools(response.messages, selectedCatId);
      toolCalls.push(...evidence.toolCalls);
      selectedCat = evidence.selectedCat;
    }
    // Score the final answer against the trace that produced it.
    trace = response.trace?.traceId
      ? { ...response.trace, traceId: response.trace.traceId }
      : undefined;
    turns.push({ role: "user", content: prompt }, { role: "assistant", content: text });
  }

  if (testCase.metadata?.group === "rag" && !retrievalContext.length) {
    throw new Error("Agent did not retrieve disease documents");
  }
  return {
    text,
    trace,
    turns,
    toolCalls,
    selectedCat,
    retrievalContext: [...new Set(retrievalContext)],
  };
};
