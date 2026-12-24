import { onDemoReset } from "@/shared/lib/demo-account";
import { catsApi } from "@/modules/cats";
import type { ChatConversation, ChatInteractionRequest, ChatMessage } from "../types/chat.types";
import type { PublicResultData, consultationResponseSchema } from "./consultation-response";
import type { z } from "zod";

type History = {
  messages: ChatMessage[];
  pending: ChatInteractionRequest | null;
  screening: PublicResultData | null;
};
const chats = new Map<string, ChatConversation>();
const histories = new Map<string, History>();

onDemoReset(() => {
  chats.clear();
  histories.clear();
});

export const chatApi = {
  async list(signal: AbortSignal) {
    signal.throwIfAborted();
    return [...chats.values()].reverse();
  },
  async create(input: { catId?: string; title?: string }, signal: AbortSignal) {
    const cat = (await catsApi.listAll(signal)).find((c) => c.id === input.catId);
    const row = {
      id: crypto.randomUUID(),
      title: input.title || "Chat baru",
      updatedAt: new Date().toISOString(),
      catId: cat?.id ?? null,
      catName: cat?.name ?? null,
    };
    chats.set(row.id, row);
    histories.set(row.id, { messages: [], pending: null, screening: null });
    return row;
  },
  async change(id: string, title?: string) {
    const row = chats.get(id);
    if (!row) return;
    if (title === undefined) {
      chats.delete(id);
      histories.delete(id);
    } else chats.set(id, { ...row, title });
  },
  async history(id: string, signal: AbortSignal): Promise<History> {
    signal.throwIfAborted();
    const history = histories.get(id);
    if (!history) throw new Error("Chat tidak ditemukan");
    return history;
  },
  async submit(
    id: string,
    input: { message: string } | { interactionId: string; response: unknown },
    signal: AbortSignal,
  ): Promise<z.infer<typeof consultationResponseSchema>> {
    signal.throwIfAborted();
    const history = histories.get(id);
    if (!history) throw new Error("Chat tidak ditemukan");
    const message = "Ini demo tampilan chat. Pesan tidak dikirim ke layanan konsultasi.";
    const messages = [...history.messages];
    if ("message" in input)
      messages.push({ id: crypto.randomUUID(), role: "user", text: input.message, parts: [] });
    messages.push({ id: crypto.randomUUID(), role: "assistant", text: message, parts: [] });
    histories.set(id, { ...history, messages });
    return { type: "error", code: "DEMO", message };
  },
};
