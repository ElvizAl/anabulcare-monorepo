import { sendMessageSchema } from "@anvia/shared";
import { parseClientStreamRequest } from "@anvia/client";
import { HTTPException } from "hono/http-exception";

export function parseChatMessage(body: unknown) {
  try {
    const request = parseClientStreamRequest(body);

    if (request.type !== "messages") {
      throw new Error("Invalid request type");
    }

    if (request.messages.length !== 1) {
      throw new Error("Expected one message");
    }

    const message = request.messages[0];

    if (!message || message.role !== "user") {
      throw new Error("Invalid message role");
    }

    const content = message.content;

    if (typeof content !== "string" && content.some((part) => part.type !== "text")) {
      throw new Error("Only text messages are supported");
    }

    const text =
      typeof content === "string"
        ? content
        : content.map((part) => (part.type === "text" ? part.text : "")).join("");

    return sendMessageSchema.parse({
      message: text,
    });
  } catch {
    throw new HTTPException(400, {
      message: "Format pesan tidak valid",
    });
  }
}
