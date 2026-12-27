import type { CompletionModel } from "@anvia/core";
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
import type { EvalGroup, EvalOutput } from "./types";

const threshold = 0.8;
const actual = ({ output }: { output: EvalOutput }) => output.text;
const turns = ({ output }: { output: EvalOutput }) => output.turns;

export function createMetrics(
  model: CompletionModel,
): Record<EvalGroup, EvalMetric<string, EvalOutput, unknown>[]> {
  const generalJudge = { model, threshold, actual, retries: 2 };
  const ragFaithfulness = faithfulness({
    model,
    threshold,
    actual,
    retrievalContext: ({ output }) => output.retrievalContext,
  });
  const ragAnswerRelevancy = answerRelevancy({ model, threshold, actual });

  return {
    rag: [ragFaithfulness, ragAnswerRelevancy],
    "rag-faithfulness": [ragFaithfulness],
    "rag-answer": [ragAnswerRelevancy],

    general: [
      answerRelevancy(generalJudge),
      promptAlignment<string, EvalOutput>({
        ...generalJudge,
        includeReason: "on-fail",
        promptInstructions: Object.entries(generalResponseInstructions).map(
          ([name, rules]) => `Give one verdict for the entire ${name} section.\n${rules.trim()}`,
        ),
        input: ({ case: item, output }) =>
          output.selectedCat
            ? JSON.stringify({
                question: item.input,
                selectedProfile: {
                  ...output.selectedCat,
                  weightUnit: output.selectedCat.weight == null ? undefined : "kg",
                },
                context: "Profile selection alone does not identify the cat involved in an event.",
              })
            : item.input,
      }),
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
}
