import type { Disease } from "./schema";

function formatText(value: string | string[] | null) {
  if (!value) return "";

  return Array.isArray(value)
    ? value.join(", ")
    : value;
}

export function buildDocumentText(disease: Disease) {
  return [
    `Penyakit: ${disease.name}`,
    `Nama alternatif: ${formatText(disease.alternateName)}`,
    `Deskripsi: ${disease.description}`,
    `Gejala umum: ${formatText(disease.commonSigns)}`,
    `Gejala khas: ${formatText(disease.characteristicSigns)}`,
    `Tanda darurat: ${formatText(disease.emergencySigns)}`,
    `Penanganan: ${formatText(disease.treatment)}`,
    `Pencegahan: ${formatText(disease.prevention)}`,
    `Peringatan: ${formatText(disease.warnings)}`,
  ].join("\n\n");
}