import { randomUUID } from "node:crypto";
import type { Message } from "@anvia/core";
import { evalPrisma } from "@anvia/db/eval";
import { z } from "zod";

export async function prepareEvalCats(userId: string) {
  const user = await evalPrisma.user.upsert({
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

// Keep only execution results, never profile data, in the metric input.
export function readGeneralTools(messages: Message[], selectedCatId: string) {
  const profile = z.object({ id: z.literal(selectedCatId) });
  const selected = profile.extend({ selected: z.literal(true) });
  const calls: string[] = [];

  for (const message of messages) {
    if (message.role !== "tool") continue;
    for (const part of message.content) {
      if (part.type !== "tool-result") continue;
      const { toolName, output } = part;
      const value = output.type === "json" ? output.value : null;
      if (
        toolName === "list_cats" &&
        !(Array.isArray(value) && value.some((cat) => selected.safeParse(cat).success))
      ) {
        calls.push("list_cats:invalid");
      } else if (toolName === "get_cat_profile" && !profile.safeParse(value).success) {
        calls.push("get_cat_profile:invalid");
      } else {
        calls.push(toolName);
      }
    }
  }
  return calls;
}
