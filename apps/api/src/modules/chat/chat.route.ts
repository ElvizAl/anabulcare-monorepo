import { parseChatMessage } from "./chat.schema";
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";

import { authenticate } from "../../shared/middlewares/authenticate.middleware";
import { validate } from "../../shared/middlewares/validate.middleware";
import { success } from "../../shared/utils/response";

import {
  conversationParamSchema,
  createConversationSchema,
  listConversationSchema,
  renameConversationSchema,
  pinConversationSchema,
  archiveConversationSchema,
  deleteAllConversationsSchema,
} from "@anvia/shared";

import { streamChat } from "./chat.stream";

import { getMessageHistory } from "./chat.history";

import { stopRun } from "./chat.registry";

import {
  stopRunParamSchema,
  historyQuerySchema,
} from "@anvia/shared";
import * as chatService from "./chat.service";

type ChatEnv = {
  Variables: {
    user: {
      id: string;
    };
  };
};

export const chatRoute = new Hono<ChatEnv>();

chatRoute.use("*", authenticate);

chatRoute.post(
  "/",
  validate("json", createConversationSchema),
  async (c) => {
    const result = await chatService.createConversation(
      c.get("user").id,
      c.req.valid("json"),
    );
    return c.json(success(result), 201);
  },
);

chatRoute.get(
  "/",
  validate("query", listConversationSchema),
  async (c) => {
    const result = await chatService.listConversations(
      c.get("user").id,
      c.req.valid("query"),
    );
    return c.json(success(result));
  },
);

chatRoute.get(
  "/:id",
  validate("param", conversationParamSchema),
  async (c) => {
    const result = await chatService.getConversation(
      c.get("user").id,
      c.req.valid("param").id,
    );
    return c.json(success(result));
  },
);

chatRoute.patch(
  "/:id/title",
  validate("param", conversationParamSchema),
  validate("json", renameConversationSchema),
  async (c) => {
    const result = await chatService.renameConversation(
      c.get("user").id,
      c.req.valid("param").id,
      c.req.valid("json"),
    );
    return c.json(success(result));
  },
);

chatRoute.patch(
  "/:id/pin",
  validate("param", conversationParamSchema),
  validate("json", pinConversationSchema),
  async (c) => {
    const result = await chatService.pinConversation(
      c.get("user").id,
      c.req.valid("param").id,
      c.req.valid("json"),
    );
    return c.json(success(result));
  },
);

chatRoute.patch(
  "/:id/archive",
  validate("param", conversationParamSchema),
  validate("json", archiveConversationSchema),
  async (c) => {
    const result = await chatService.archiveConversation(
      c.get("user").id,
      c.req.valid("param").id,
      c.req.valid("json"),
    );
    return c.json(success(result));
  },
);

chatRoute.delete(
  "/:id",
  validate("param", conversationParamSchema),
  async (c) => {
    const result = await chatService.deleteConversation(
      c.get("user").id,
      c.req.valid("param").id,
    );
    return c.json(success(result));
  },
);

chatRoute.delete(
  "/",
  validate("json", deleteAllConversationsSchema),
  async (c) => {
    const result = await chatService.deleteAllConversations(
      c.get("user").id,
    );
    return c.json(success(result));
  },
);

chatRoute.post(
  "/:id/messages",

  zValidator("param", conversationParamSchema),

  async (c) => {
    const user = c.get("user");

    const { id } = c.req.valid("param");

    const body = await c.req.json().catch(() => null);

    const { message } = parseChatMessage(body);

    return streamChat(
      c,
      user.id,
      id,
      message,
    );
  },
);


chatRoute.get(
  "/:id/messages",

  zValidator("param", conversationParamSchema),
  zValidator("query", historyQuerySchema),

  async (c) => {
    const user = c.get("user");

    const { id } = c.req.valid("param");

    const query = c.req.valid("query");

    const result = await getMessageHistory(
      user.id,
      id,
      query,
    );

    return c.json(result);
  },
);


chatRoute.post(
  "/:id/runs/:runId/stop",

  zValidator("param", stopRunParamSchema),

  async (c) => {
    const user = c.get("user");

    const { id, runId } = c.req.valid("param");

    await chatService.getConversation(
      user.id,
      id,
    );

    const stopped = stopRun(
      id,
      user.id,
      runId,
    );

    return c.json({
      stopped,
    });
  },
);
