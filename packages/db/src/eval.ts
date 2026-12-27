import { PrismaPg } from "@prisma/adapter-pg";
import { evalDatabaseUrl } from "./eval-url";
import { PrismaClient } from "./generated/prisma/client";

export const evalPrisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: evalDatabaseUrl }),
  omit: { user: { passwordHash: true } },
});
