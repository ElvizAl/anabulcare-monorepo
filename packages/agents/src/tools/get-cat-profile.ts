import { createTool } from "@anvia/core";
import { prisma } from "@anvia/db";
import { z } from "zod";

import { getAgentContext } from "../lib/context";

export const getCatProfile = createTool({
  name: "get_cat_profile",

  description: `
    Retrieve a cat profile belonging to
    the authenticated user.

    Use the profile to personalize relevant answers.
  `,

  inputSchema: z.object({
    catId: z.string().min(1),
  }),

  handler: async ({ catId }) => {
    const context = getAgentContext();

    context.signal.throwIfAborted();

    context.onActivity?.(
      "Membaca profil kucing",
    );

    const cat = await prisma.cat.findFirst({
      where: {
        id: catId,
        userId: context.userId,
      },

      select: {
        id: true,
        name: true,
        breed: true,
        sex: true,
        birthDate: true,
        weight: true,
      },
    });

    if (!cat) {
      return {
        error: "Cat not found",
      };
    }

    return {
      ...cat,
      birthDate: cat.birthDate?.toISOString() ?? null,
      weight: cat.weight == null
        ? null
        : Number(cat.weight),
    };
  },
});