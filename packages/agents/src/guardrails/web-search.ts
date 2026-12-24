const allowedQueries = new Set([
  "harga makanan kucing indonesia",
  "harga makanan kitten indonesia",
  "cat food recall",
  "feline veterinary guidelines",
  "cat nutrition guidelines",
]);

export async function allowWebQuery(query: string) {
  const normalized = query
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  return allowedQueries.has(normalized);
}
