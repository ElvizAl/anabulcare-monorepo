import { PassThrough } from "node:stream";

import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";

import { createClientStreamResponse } from "@anvia/server";

import type { ClientStreamEvent } from "@anvia/client";

import { prisma } from "@anvia/db";

import { generalAgent, agentContext, parseCitations, allowWebQuery } from "@anvia/agents";

import type { AgentContext } from "@anvia/agents";

import { getConversation, generateConversationTitle } from "./chat.service";
import { readToolCalls } from "./chat.tools";

import { startRun, finishRun } from "./chat.registry";

export async function streamChat(
  c: Context,
  userId: string,
  conversationId: string,
  message: string,
) {
  const conversation = await getConversation(userId, conversationId);

  if (conversation.mode !== "GENERAL") {
    throw new HTTPException(400, {
      message: "Mode konsultasi belum tersedia",
    });
  }

  const run = startRun(conversationId, userId);

  const events = new PassThrough({
    objectMode: true,
  });

  const timeout = AbortSignal.timeout(60_000);

  const signal = AbortSignal.any([run.controller.signal, c.req.raw.signal, timeout]);

  const runId = run.runId;

  let completed = false;

  function send(event: ClientStreamEvent) {
    if (!events.destroyed && !events.writableEnded) {
      events.write(event);
    }
  }

  events.once("close", () => {
    if (!completed) {
      run.controller.abort();
    }
  });

  const context: AgentContext = {
    userId,
    cats: prisma.cat,
    selectedCatId: conversation.catId,
    sessionId: conversationId,
    prompt: message,
    signal,

    sources: new Map(),
    diseaseIds: new Set(),

    webIndex: 0,

    allowWebQuery,

    onActivity(status) {
      if (signal.aborted) return;

      send({
        type: "data",
        runId,
        name: "activity",
        data: status,
        transient: true,
      });
    },
  };

  async function execute() {
    try {
      send({
        type: "run_start",
        runId,
        source: "agent",
      });

      signal.throwIfAborted();

      const result = await agentContext.run(
        context,

        () =>
          generalAgent.generate({
            prompt: message,

            session: {
              sessionId: conversationId,
              userId,
            },

            abortSignal: signal,
          }),
      );

      signal.throwIfAborted();

      if (result.type === "blocked") {
        send({
          type: "run_end",
          runId,
          status: "blocked",
        });

        return;
      }

      if (result.type !== "response") {
        throw new Error("Unexpected agent outcome");
      }

      const response = parseCitations(result.output, context.sources);

      if (!response) {
        send({
          type: "run_end",
          runId,
          status: "blocked",
        });

        return;
      }

      const messageId = result.runId;
      let first = result.messages.length;
      while (first > 0 && result.messages[first - 1].role !== "user") first--;
      const toolCalls = result.messages.slice(first).flatMap(readToolCalls);
      const partId = crypto.randomUUID();

      const citations = response.citations.map(({ id, index, title, urls }) => ({
        id,
        index,
        title,
        urls,
      }));

      signal.throwIfAborted();

      await prisma.$transaction([
        prisma.conversationResponse.create({
          data: {
            conversationId,
            runId: result.runId,
            citations,
          },
        }),

        prisma.conversation.update({
          where: {
            id: conversationId,
            userId,
          },

          data: {
            lastMessageAt: new Date(),
          },
        }),
      ]);

      if (conversation.titleStatus === "PENDING") {
        void generateConversationTitle(userId, conversationId, message).catch(() => {
          console.error("Auto title failed");
        });
      }

      send({
        type: "message_start",
        runId,
        messageId,
        role: "assistant",
      });

      send({
        type: "text_start",
        runId,
        messageId,
        partId,
      });

      send({
        type: "text_delta",
        runId,
        messageId,
        partId,
        delta: response.content,
      });

      send({
        type: "text_end",
        runId,
        messageId,
        partId,
      });

      send({
        type: "message_end",
        runId,
        messageId,

        metadata: {
          citations,
          toolCalls,
        },
      });

      send({
        type: "run_end",
        runId,
        status: "completed",
        text: response.content,
      });
    } catch {
      if (signal.aborted && !timeout.aborted) {
        send({
          type: "run_end",
          runId,
          status: "cancelled",
        });

        return;
      }

      send({
        type: "error",
        runId,

        error: {
          message: timeout.aborted ? "Waktu pemrosesan habis." : "Gagal memproses pesan.",
        },
      });

      send({
        type: "run_end",
        runId,
        status: "error",
      });
    } finally {
      completed = true;

      events.end();

      finishRun(conversationId, runId);
    }
  }

  const response = createClientStreamResponse({
    events,

    format: "sse",

    headers: {
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });

  void execute();

  return response;
}
