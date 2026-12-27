import { z } from "zod";

const blankAsUndefined = (value: unknown) => value === "" ? undefined : value;

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().regex(/^[a-f0-9]{64}$/),
  JWT_EXPIRES_IN: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_EXPIRES_IN: z.coerce.number().int().positive().default(604800),
  LLM_API_KEY: z.string().min(1),
  LLM_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  LLM_MODEL: z.string().min(1).default("gpt-4o-mini"),
  JUDGE_API_KEY: z.string().optional(),
  JUDGE_BASE_URL: z.preprocess(blankAsUndefined, z.string().url().default("https://api.openai.com/v1")),
  JUDGE_MODEL: z.preprocess(blankAsUndefined, z.string().min(1).default("gpt-4o-mini")),
  TAVILY_API_KEY: z.string().min(1),
  ANVIA_LENS_BASE_URL: z.preprocess(blankAsUndefined, z.string().url().optional()),
  ANVIA_LENS_PUBLIC_KEY: z.string().optional(),
  ANVIA_LENS_SECRET_KEY: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export const env = envSchema.parse(process.env);
