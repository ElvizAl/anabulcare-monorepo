import { createTool } from "@anvia/core";
import { prisma } from "@anvia/db";
import { z } from "zod";

import { getAgentContext } from "../lib/context";

export const getCatProfile = createTool({
  name: "get_cat_profile",

  description: `
    Retrieve a cat profile belonging to the authenticated user.
    Use this information to personalize relevant answers.
  `,

  inputSchema: z.object({
    catId: z.string().uuid(),
  }),

  handler: async ({ catId }) => {
    const context = getAgentContext();

    context.signal.throwIfAborted();

    context.onActivity?.("Membaca profil kucing");

    const cat = await prisma.cat.findFirst({
      where: {
        id: catId,
        userId: context.userId,
      },

      select: {
        id: true,
        name: true,
        breed: true,
        gender: true,
        birthDate: true,
        weight: true,
        isNeutered: true,
        vaccinationStatus: true,
        medicalHistory: true,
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
    };
  },
});