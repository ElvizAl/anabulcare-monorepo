import { z } from "zod";

export const ragEnvSchema = z.object({
  SUMOPOD_API_KEY: z.string().trim().min(1),
  SUMOPOD_BASE_URL: z.httpUrl(),
  QDRANT_URL: z.url({ protocol: /^https?$/ }),
});

export const env = ragEnvSchema.parse(process.env);
