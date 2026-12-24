import { z } from "zod";

const resultSchema = z.object({
  type: z.literal("tool-result"),
  toolName: z.string(),
  output: z.object({ type: z.string() }),
});

// Only expose names and execution status, never tool inputs or result payloads.
export function readToolCalls(message: unknown) {
  const parsed = z
    .object({ role: z.literal("tool"), content: z.array(z.unknown()) })
    .safeParse(message);
  if (!parsed.success) return [];
  return parsed.data.content.flatMap((part) => {
    const result = resultSchema.safeParse(part);
    if (!result.success) return [];
    const { toolName, output } = result.data;
    const failed = output.type.startsWith("error-") || output.type === "execution-denied";
    return [{ toolName, failed }];
  });
}
