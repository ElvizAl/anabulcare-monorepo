import { z } from "zod";

export const conversationParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const createConversationSchema = z
  .object({
    mode: z
      .enum(["GENERAL", "CONSULTATION"])
      .default("GENERAL"),

    catId: z.string().trim().min(1).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.mode !== "CONSULTATION" || !!data.catId,
    {
      message: "Pilih kucing untuk memulai konsultasi",
      path: ["catId"],
    },
  );

export const listConversationSchema = z.object({
  q: z.string().trim().max(100).optional(),

  archived: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  page: z.coerce
    .number()
    .int()
    .positive()
    .max(10000)
    .default(1),

  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .default(20),
});

export const renameConversationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Judul tidak boleh kosong")
      .max(100, "Judul maksimal 100 karakter"),
  })
  .strict();

export const pinConversationSchema = z
  .object({
    pinned: z.boolean(),
  })
  .strict();

export const archiveConversationSchema = z
  .object({
    archived: z.boolean(),
  })
  .strict();

export const deleteAllConversationsSchema = z
  .object({
    confirm: z.literal(true),
  })
  .strict();

export const stopRunParamSchema = z.object({
  id: z.string().trim().min(1),
  runId: z.string().uuid(),
});

export const historyQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(30),

  before: z.coerce
    .number()
    .int()
    .nonnegative()
    .optional(),
});

export type HistoryQueryInput = z.infer<
  typeof historyQuerySchema
>;

export const sendMessageSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1, "Pesan tidak boleh kosong")
      .max(4000, "Pesan maksimal 4000 karakter"),
  })
  .strict();

export type CreateConversationInput = z.infer<
  typeof createConversationSchema
>;

export type ListConversationInput = z.infer<
  typeof listConversationSchema
>;

export type RenameConversationInput = z.infer<
  typeof renameConversationSchema
>;

export type PinConversationInput = z.infer<
  typeof pinConversationSchema
>;

export type ArchiveConversationInput = z.infer<
  typeof archiveConversationSchema
>;

export type SendMessageInput = z.infer<
  typeof sendMessageSchema
>;
