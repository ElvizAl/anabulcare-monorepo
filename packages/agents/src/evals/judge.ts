import { env } from "@anvia/env";
import { createOpenAI } from "@anvia/openai";

if (!env.JUDGE_API_KEY?.trim()) {
  throw new Error("JUDGE_API_KEY is required for evaluation metrics");
}

const openai = createOpenAI({
  apiKey: env.JUDGE_API_KEY,
  baseUrl: env.JUDGE_BASE_URL,
});

const modelId = env.JUDGE_MODEL;

export const judgeModel = openai(modelId, {
  api: "chat",
});
