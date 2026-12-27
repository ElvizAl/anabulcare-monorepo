import { defineGuardrailPolicy, defineOutputGuardrail } from "@anvia/core/guardrails";

import { getAgentContext } from "../lib/context";
import { parseCitations } from "../citations/parser";

// Only consider the final plain sentence, including one after a paragraph break.
function removeClosingOffer(text: string, prompt: string) {
  const last = /(?:\r?\n[ \t]*\r?\n|(?<=[.!?])[ \t]+)([^.!?\r\n]{1,220}[.!]?)$/u.exec(
    text.trimEnd(),
  );
  if (!last) return text;

  const body = text.slice(0, last.index).trimEnd();
  const closing = last[1].trim();
  if (/^\s*>/.test(body.slice(body.lastIndexOf("\n") + 1)) && !last[0].includes("\n")) return text;
  if (!body.trim() || !/^[\p{L} ,()'-]{1,220}[.!]?$/u.test(closing)) return text;

  const safety =
    /\b(darurat|segera|dokter|klinik|bahaya|napas|obat|jangan|hindari|risiko|waspada)\b/i;
  const drafting =
    /\b(tulis(kan)?|buatkan|bikinin|susun|contoh|kutip|terjemahkan|caption|poster|pengumuman|tawaran)\b/i;
  if (safety.test(closing) || drafting.test(prompt)) return text;

  const offer = /^(?:kalau|jika)\s+(?:(?:kamu|anda)\s+)?(?:mau|ingin|butuh)\b/i;
  const assistance = /\b(?:aku|saya)\s+(?:bisa|dapat)\s+(?:bantu|membantu|buatkan|membuatkan)\b/i;
  const invitation = /\b(?:tinggal|silakan)\s+(?:bilang|beri tahu|beritahu)\b/i;
  if (/^(?:kalau|jika) nanti\b[^,]+,\s*(?:aku|saya)\b/i.test(closing) && assistance.test(closing))
    return body;
  if (offer.test(closing) && (assistance.test(closing) || invitation.test(closing))) return body;
  if (closing.search(assistance) === 0) return body;
  if (/^tinggal bilang( saja)?( ya)?[.!]?$/i.test(closing)) return body;
  return text;
}

export const generalGuardrails = defineGuardrailPolicy({
  id: "general-guardrails",

  mode: "enforce",

  output: [
    defineOutputGuardrail({
      id: "validate-general-response",

      check({ outputText }, actions) {
        const context = getAgentContext();

        context.signal.throwIfAborted();

        context.onActivity?.("Memeriksa jawaban");

        if (!outputText.trim()) {
          return actions.block({
            reason: "empty_response",
            message: "Jawaban tidak tersedia.",
          });
        }

        if (/https?:\/\//i.test(outputText)) {
          return actions.block({
            reason: "unverified_url",
            message: "Referensi tidak dapat diverifikasi.",
          });
        }

        const result = parseCitations(outputText, context.sources);

        if (!result) {
          return actions.block({
            reason: "invalid_citation",
            message: "Sumber jawaban tidak valid.",
          });
        }

        const answer = removeClosingOffer(outputText, context.prompt);
        if (answer === outputText) return actions.allow();

        return actions.rewrite({
          reason: "unsolicited_closing_offer",
          outputText: answer,
        });
      },
    }),
  ],
});
