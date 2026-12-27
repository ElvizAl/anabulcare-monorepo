import { defineConfig } from "prisma/config";
import { evalDatabaseUrl } from "./src/eval-url";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: evalDatabaseUrl },
});
