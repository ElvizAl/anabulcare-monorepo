import { apiClient, refreshAccessToken } from "@/shared/lib/api-client";
import { getAccessToken } from "@/shared/lib/auth-storage";

import { createHttpClientTransport } from "@anvia/client";

export function createChatTransport(getId: () => string) {
  return createHttpClientTransport({
    endpoint: "/v1/conversations",
    async fetch(_, init) {
      const url = apiClient.getUri({ url: "/v1/conversations/" + getId() + "/messages" });
      const response = await fetch(url, init);
      if (response.status !== 401) return response;
      const headers = new Headers(init?.headers);
      headers.set("Authorization", "Bearer " + (await refreshAccessToken()));
      return fetch(url, { ...init, headers });
    },

    format: "sse",

    init: {
      credentials: "include",
    },

    headers: () => {
      const headers = new Headers({
        "Content-Type": "application/json",
      });

      const token = getAccessToken();

      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      return headers;
    },

    body: ({ request }) => {
      if (request.type !== "messages") {
        throw new Error("Unsupported request");
      }

      return JSON.stringify({
        type: "messages",
        messages: request.messages.slice(-1),
      });
    },
  });
}
