import { createTool } from "@anvia/core";
import { prisma } from "@anvia/db";
import { z } from "zod";

import { getAgentContext } from "../lib/context";

export const listCats = createTool({
  name: "list_cats",

  description: `
    Retrieve the authenticated user's cats.

    Use this tool when the user mentions a cat
    whose identity is not yet known.
  `,

  inputSchema: z.object({}),

  handler: async () => {
    const context = getAgentContext();

    context.signal.throwIfAborted();

    context.onActivity?.(
      "Memuat daftar kucing",
    );

    const cats = await prisma.cat.findMany({
      where: {
        userId: context.userId,
      },

      select: {
        id: true,
        name: true,
      },
    });
    return cats.map((cat) => ({ ...cat, selected: cat.id === context.selectedCatId }));
  },
});
