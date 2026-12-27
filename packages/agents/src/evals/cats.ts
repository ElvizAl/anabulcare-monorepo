import { randomUUID } from "node:crypto";
import type { Message } from "@anvia/core";
import type { evalPrisma } from "@anvia/db/eval";
import { z } from "zod";
import type { EvalOutput } from "./types";

export async function prepareEvalCats(userId: string, db: typeof evalPrisma) {
  const user = await db.user.upsert({
    where: { id: userId },
    update: {},
    create: {
      id: userId,
      name: "General Eval",
      email: `${randomUUID()}@example.invalid`,
      passwordHash: "disabled",
      cats: {
        create: [
          { name: "Mochi", breed: "Persia", weight: 3.6, gender: "FEMALE" },
          { name: "Bolu", breed: "Domestik", weight: 4.2, gender: "MALE" },
        ],
      },
    },
    select: { cats: { select: { id: true, name: true } } },
  });

  const selected = user.cats.find((cat) => cat.name === "Bolu");
  if (!selected) throw new Error("Missing selected cat in General eval fixtures");
  return selected.id;
}

// Only expose verified fields from the selected eval fixture. Omit IDs and other pets.
export function readGeneralTools(messages: Message[], selectedCatId: string) {
  const cat = z.object({ id: z.literal(selectedCatId), name: z.string().min(1) });
  const selected = cat.extend({ selected: z.literal(true) });
  const profile = cat.extend({ breed: z.string().nullable(), weight: z.number().nullable() });
  const toolCalls: string[] = [];
  let selectedCat: EvalOutput["selectedCat"];

  for (const message of messages) {
    if (message.role !== "tool") continue;
    for (const part of message.content) {
      if (part.type !== "tool-result") continue;
      const { toolName, output } = part;
      const value = output.type === "json" ? output.value : null;
      if (toolName === "list_cats") {
        const match = Array.isArray(value)
          ? value.map((entry) => selected.safeParse(entry)).find((entry) => entry.success)
          : undefined;
        if (!match) {
          toolCalls.push("list_cats:invalid");
          continue;
        }
        selectedCat ??= { name: match.data.name };
      }
      if (toolName === "get_cat_profile") {
        const match = profile.safeParse(value);
        if (!match.success) {
          toolCalls.push("get_cat_profile:invalid");
          continue;
        }
        const { name, breed, weight } = match.data;
        selectedCat = { name, breed, weight };
      }
      toolCalls.push(toolName);
    }
  }
  return { toolCalls, selectedCat };
}
