import { createTool } from "@anvia/core";
import { z } from "zod";

import { getAgentContext } from "../lib/context";

export const listCats = createTool({
  name: "list_cats",

  description: `
    List the user's cats with names, IDs and the current selection.
    Call once for an unnamed personal cat, including "kucingku" or
    "kucing saya" in a request for help with a missing cat.
    Selection identifies the active profile only. For a missing pet,
    do not infer its identity or volunteer names. Never delay emergency care.
  `,

  inputSchema: z.object({}),

  handler: async () => {
    const context = getAgentContext();

    context.signal.throwIfAborted();

    context.onActivity?.("Memuat daftar kucing");

    const cats = await context.cats.findMany({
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
