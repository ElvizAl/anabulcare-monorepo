import { env } from "@anvia/env";
import { createOpenAI } from "@anvia/openai";

const openai = createOpenAI({
  apiKey: env.LLM_API_KEY,
  baseUrl: env.LLM_BASE_URL,
});

export const model = openai(env.LLM_MODEL, {
  api: "chat",
});