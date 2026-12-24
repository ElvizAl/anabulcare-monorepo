import { z } from "zod";

import { prisma } from "@anvia/db";
import { createMemoryScopeKey } from "@anvia/core/memory";

import { getConversation } from "./chat.service";
import { readToolCalls } from "./chat.tools";

import type { HistoryQueryInput } from "@anvia/shared";

const citationSchema = z.array(
  z.object({
    id: z.string(),
    index: z.number().int().positive(),
    title: z.string(),
    urls: z.array(
      z.string().url().refine((value) => {
        const url = new URL(value);

        return ["http:", "https:"].includes(url.protocol);
      }),
    ),
  }),
);

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),

  content: z.union([
    z.string(),

    z.array(
      z.object({
        type: z.string(),
        text: z.string().optional(),
      }).passthrough(),
    ),
  ]),
});

function extractText(message: unknown) {
  const result = messageSchema.safeParse(message);

  if (!result.success) {
    return null;
  }

  const { content } = result.data;

  if (typeof content === "string") {
    return content;
  }

  return content
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("");
}

export async function getMessageHistory(
  userId: string,
  conversationId: string,
  input: HistoryQueryInput,
) {
  await getConversation(userId, conversationId);

  const scopeKey = createMemoryScopeKey({
    scope: {
      userId,
      sessionId: conversationId,
    },
  });

  const memory = await prisma.agentMemorySession.findUnique({
    where: {
      scopeKey,
    },

    select: {
      id: true,
    },
  });

  if (!memory) {
    return {
      data: [],
      nextCursor: null,
    };
  }

  const messages = await prisma.agentMemoryMessage.findMany({
    where: {
      memorySessionId: memory.id,

      role: {
        in: ["user", "assistant"],
      },

      ...(input.before !== undefined && {
        position: {
          lt: input.before,
        },
      }),
    },

    orderBy: {
      position: "desc",
    },

    take: input.limit + 1,

    select: {
      id: true,
      runId: true,
      position: true,
      role: true,
      message: true,
      createdAt: true,
    },
  });

  const hasMore = messages.length > input.limit;

  const page = messages.slice(0, input.limit);

  const runIds = [
    ...new Set(page.map((message) => message.runId)),
  ];

  const responses = await prisma.conversationResponse.findMany({
    where: {
      conversationId,

      runId: {
        in: runIds,
      },
    },

    select: {
      runId: true,
      citations: true,
    },
  });

  const responseMap = new Map(
    responses.map((response) => [
      response.runId,
      response.citations,
    ]),
  );

  const finalMessages = await prisma.agentMemoryMessage.groupBy({
    by: ["runId"],

    where: {
      memorySessionId: memory.id,
      role: "assistant",

      runId: {
        in: runIds,
      },
    },

    _max: {
      position: true,
    },
  });

  const finalPositions = new Map(
    finalMessages.map((message) => [
      message.runId,
      message._max.position,
    ]),
  );

  const toolMessages = await prisma.agentMemoryMessage.findMany({
    where: {
      memorySessionId: memory.id,
      role: "tool",
      runId: { in: responses.map((response) => response.runId) },
    },
    orderBy: { position: "asc" },
    select: { runId: true, message: true },
  });
  const toolsByRun = new Map<string, ReturnType<typeof readToolCalls>>();
  for (const row of toolMessages) {
    const calls = toolsByRun.get(row.runId) ?? [];
    calls.push(...readToolCalls(row.message));
    toolsByRun.set(row.runId, calls);
  }

  const nextCursor = hasMore
    ? page.at(-1)?.position ?? null
    : null;

  const data = [];

  for (const message of page.reverse()) {
    const text = extractText(message.message);

    if (!text?.trim()) {
      continue;
    }

    if (message.role === "user") {
      data.push({
        id: message.id,
        role: "user",
        content: text,
        citations: [],
        createdAt: message.createdAt,
      });

      continue;
    }

    if (
      message.position !== finalPositions.get(message.runId)
    ) {
      continue;
    }

    const saved = responseMap.get(message.runId);

    const parsed = citationSchema.safeParse(saved);

    if (!parsed.success) {
      continue;
    }

    const citations = parsed.data;

    const content = text.replace(
      /\[\[([DW][1-9]\d*)\]\]/g,
      (_, id: string) => {
        const citation = citations.find(
          (item) => item.id === id,
        );

        return citation
          ? `[${citation.index}]`
          : "";
      },
    );

    data.push({
      id: message.id,
      role: "assistant",
      content,
      citations,
      toolCalls: toolsByRun.get(message.runId) ?? [],
      createdAt: message.createdAt,
    });
  }

  return {
    data,
    nextCursor,
  };
}
