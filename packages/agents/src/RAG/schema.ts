import { z } from "zod";

const medicalText = z.union([
  z.string(),
  z.array(z.string()),
]);

export const diseaseSchema = z.object({
  id: z.number().int().positive(),
  slug: z.string().min(1),
  name: z.string().min(1),
  alternateName: medicalText.nullable(),
  description: z.string().min(1),
  commonSigns: medicalText,
  characteristicSigns: medicalText,
  emergencySigns: medicalText,
  treatment: medicalText,
  prevention: medicalText,
  warnings: medicalText.nullable(),
  sources: z.array(
    z.union([
      z.string(),
      z.record(z.string(), z.unknown()),
    ]),
  ),
  pages: z.unknown(),
  knowledgeVersion: z.union([
    z.number(),
    z.string(),
  ]),
}).passthrough();

export const diseasesSchema = z
  .array(diseaseSchema)
  .min(1)
  .refine(
    (items) =>
      new Set(items.map((item) => item.id)).size === items.length,
    "Duplicate disease ID",
  )
  .refine(
    (items) =>
      new Set(items.map((item) => item.slug)).size === items.length,
    "Duplicate disease slug",
  );

export const diseaseSummarySchema = diseaseSchema
  .pick({
    id: true,
    name: true,
    alternateName: true,
    commonSigns: true,
    characteristicSigns: true,
    emergencySigns: true,
  })
  .strip();

export type Disease = z.infer<typeof diseaseSchema>;

export type DiseaseSummary = z.infer<
  typeof diseaseSummarySchema
>;