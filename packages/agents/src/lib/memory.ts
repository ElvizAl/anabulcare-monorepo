import { PrismaMemoryStore } from "@anvia/memory-prisma";
import { prisma } from "@anvia/db";

export const memoryStore = new PrismaMemoryStore({
  client: prisma,
});