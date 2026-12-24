import type { Context } from "hono";

import { streamSSE } from "hono/streaming";
import { HTTPException } from "hono/http-exception";

import { prisma } from "@anvia/db";

import {
  generalAgent,
  agentContext,
  parseCitations,
  allowWebQuery,
} from "@anvia/agents";

import type { AgentContext } from "@anvia/agents";

import {
  getConversation,
  generateConversationTitle,
  touchConversation,
} from "./chat.service";

import {
  startRun,
  finishRun,
} from "./chat.registry";

export async function streamChat(
  c: Context,
  userId: string,
  conversationId: string,
  message: string,
) {
  const conversation = await getConversation(
    userId,
    conversationId,
  );

  if (conversation.mode !== "GENERAL") {
    throw new HTTPException(400, {
      message: "Mode konsultasi belum tersedia",
    });
  }

  const run = startRun(
    conversationId,
    userId,
  );

  const timeout = AbortSignal.timeout(60_000);

  const signal = AbortSignal.any([
    run.controller.signal,
    c.req.raw.signal,
    timeout,
  ]);

  return streamSSE(c, async (stream) => {
    let disconnected = false;

    stream.onAbort(() => {
      disconnected = true;
      run.controller.abort();
    });

    async function send(
      event: string,
      data: Record<string, unknown> = {},
    ) {
      if (disconnected) {
        return;
      }

      await stream.writeSSE({
        event,

        data: JSON.stringify({
          runId: run.runId,
          ...data,
        }),
      });
    }

    let activityQueue = Promise.resolve();

    function queueActivity(status: string) {
      activityQueue = activityQueue
        .then(async () => {
          if (!signal.aborted) {
            await send("activity", {
              status,
            });
          }
        })
        .catch(() => {
          run.controller.abort();
        });
    }

    try {
      await send("started", {
        conversationId,
      });

      signal.throwIfAborted();

      const context: AgentContext = {
        userId,
        sessionId: conversationId,
        prompt: message,
        signal,

        sources: new Map(),
        diseaseIds: new Set(),

        webIndex: 0,

        allowWebQuery,

        onActivity(status) {
          queueActivity(status);
        },
      };

      const result = await agentContext.run(
        context,

        async () => {
          return generalAgent.generate({
            prompt: message,

            session: {
              userId,
              sessionId: conversationId,
            },

            abortSignal: signal,
          });
        },
      );

      await activityQueue;

      signal.throwIfAborted();

      if (result.type === "blocked") {
        await send("blocked", {
          message: "Jawaban tidak lolos pemeriksaan.",
        });

        return;
      }

      if (result.type !== "response") {
        await send("error", {
          message: "Agent belum menghasilkan jawaban.",
        });

        return;
      }

      const response = parseCitations(
        result.output,
        context.sources,
      );

      if (!response) {
        await send("blocked", {
          message: "Referensi jawaban tidak valid.",
        });

        return;
      }

      signal.throwIfAborted();

      await prisma.conversationResponse.create({
        data: {
          conversationId,
          runId: result.runId,

          citations: response.citations.map(
            ({ id, index, title, urls }) => ({
              id,
              index,
              title,
              urls,
            }),
          ),
        },
      });

      await touchConversation(
        userId,
        conversationId,
      );

      if (conversation.titleStatus === "PENDING") {
        void generateConversationTitle(
          userId,
          conversationId,
          message,
        ).catch(() => {
          console.error("Auto title failed");
        });
      }

      await send("final", {
        messageId: result.runId,
        content: response.content,
        citations: response.citations,
      });
    } catch (error) {
      if (timeout.aborted) {
        await send("error", {
          message: "Waktu pemrosesan habis.",
        });

        return;
      }

      if (signal.aborted) {
        await send("stopped");

        return;
      }

      console.error(
        "Chat generation failed",
        error instanceof Error
          ? error.name
          : "UnknownError",
      );

      await send("error", {
        message: "Gagal memproses pesan.",
      });
    } finally {
      finishRun(
        conversationId,
        run.runId,
      );
    }
  });
}
