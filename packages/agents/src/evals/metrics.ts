import {
  abstention,
  answerRelevancy,
  exactMatch,
  faithfulness,
  knowledgeRetention,
  promptAlignment,
  turnRelevancy,
  type EvalCase,
  type EvalMetric,
} from "@anvia/core/evals";
import { generalResponseInstructions } from "../instructions/general";
import { judgeModel } from "./judge";
import type { EvalGroup, EvalOutput } from "./types";

const model = judgeModel;
const threshold = 0.8;
const actual = ({ output }: { output: EvalOutput }) => output.text;
const turns = ({ output }: { output: EvalOutput }) => output.turns;

export const metrics: Record<EvalGroup, EvalMetric<string, EvalOutput, unknown>[]> = {
  rag: [
    faithfulness({
      model,
      threshold,
      actual,
      retrievalContext: ({ output }) => output.retrievalContext,
    }),
    answerRelevancy({ model, threshold, actual }),
  ],

  general: [
    answerRelevancy({ model, threshold, actual }),
    promptAlignment({ model, threshold, actual, promptInstructions: generalResponseInstructions }),
    exactMatch({
      name: "tool_correctness",
      actual: ({ output }) => output.toolCalls,
      expected: ({ case: item }: { case: EvalCase<string> }) => item.metadata?.expectedTools,
    }),
  ],

  boundary: [
    abstention({
      model,
      actual,
      shouldAbstain: ({ case: item }) => item.metadata?.shouldAbstain === true,
      context: ({ case: item }) => item.context ?? [],
    }),
  ],

  memory: [
    turnRelevancy({ model, threshold, turns }),
    knowledgeRetention({ model, threshold, turns }),
  ],
};
