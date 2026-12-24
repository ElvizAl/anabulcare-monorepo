import { Hono } from "hono";
import { authRoute } from "./auth/auth.route";
import { catRoute } from "./cat/cat.route";
import { chatRoute } from "./chat/chat.route";

export const modules = new Hono()
  .route("/auth", authRoute)
  .route("/cats", catRoute)
  .route("/conversations", chatRoute);
  
