const { DATABASE_URL, EVAL_DATABASE_URL } = process.env;

if (!DATABASE_URL || !EVAL_DATABASE_URL) {
  throw new Error("Set DATABASE_URL and EVAL_DATABASE_URL in .env.eval");
}

const app = new URL(DATABASE_URL);
const evaluation = new URL(EVAL_DATABASE_URL);

if (
  !["postgres:", "postgresql:"].includes(evaluation.protocol) ||
  !evaluation.hostname ||
  !/^\/[\w-]+$/.test(evaluation.pathname) ||
  evaluation.searchParams.has("database") ||
  evaluation.searchParams.has("dbname") ||
  evaluation.pathname === decodeURIComponent(app.pathname)
) {
  throw new Error("EVAL_DATABASE_URL must point to a separate PostgreSQL database");
}

export const evalDatabaseUrl = EVAL_DATABASE_URL;
