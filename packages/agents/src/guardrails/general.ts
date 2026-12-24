import {
  defineGuardrailPolicy,
  defineOutputGuardrail,
} from "@anvia/core/guardrails";

import { getAgentContext } from "../lib/context";
import { parseCitations } from "../citations/parser";

export const generalGuardrails = defineGuardrailPolicy({
  id: "general-guardrails",

  mode: "enforce",

  output: [
    defineOutputGuardrail({
      id: "validate-general-response",

      check({ outputText }, actions) {
        const context = getAgentContext();

        context.signal.throwIfAborted();

        context.onActivity?.(
          "Memeriksa jawaban",
        );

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

        const result = parseCitations(
          outputText,
          context.sources,
        );

        if (!result) {
          return actions.block({
            reason: "invalid_citation",
            message: "Sumber jawaban tidak valid.",
          });
        }

        return actions.allow();
      },
    }),
  ],
});