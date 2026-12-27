import { createTool } from "@anvia/core";
import { z } from "zod";

import { getAgentContext } from "../lib/context";

export const getCatProfile = createTool({
  name: "get_cat_profile",

  description: `
    Read stored details such as breed, weight or birth date for a cat
    identified by list_cats. Call only when a stored detail is needed.
    The name and current selection are already available from list_cats.
  `,

  inputSchema: z.object({
    catId: z.string().uuid(),
  }),

  handler: async ({ catId }) => {
    const context = getAgentContext();

    context.signal.throwIfAborted();

    context.onActivity?.("Membaca profil kucing");

    const cat = await context.cats.findFirst({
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
