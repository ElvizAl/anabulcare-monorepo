import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { chatApi } from "../api/chat.api";
import type { ConversationFilters } from "../types/chat.types";

export const chatKeys = (userId: string) => {
  const all = ["chat", userId] as const;
  return {
    all,
    lists: [...all, "list"],
    detail: (id: string) => [...all, "detail", id],
    history: (id: string) => [...all, "history", id],
  };
};
export function useConversations(userId: string, filters: ConversationFilters) {
  return useInfiniteQuery({
    queryKey: [...chatKeys(userId).lists, filters],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      chatApi.list({ ...filters, page: pageParam, limit: 20 }, signal),
    getNextPageParam: ({ pagination: p }) => (p.hasNextPage ? p.page + 1 : undefined),
    staleTime: 30000,
  });
}
export function useConversation(userId: string, id: string) {
  const client = useQueryClient();
  const detail = useQuery({
    queryKey: chatKeys(userId).detail(id),
    enabled: !!id,
    queryFn: ({ signal }) => chatApi.detail(id, signal),
    refetchInterval: (q) => (q.state.data?.titleStatus === "GENERATING" ? 2000 : false),
  });
  const status = detail.data?.titleStatus;
  useEffect(() => {
    if (status === "GENERATED" || status === "MANUAL")
      void client.invalidateQueries({ queryKey: chatKeys(userId).lists });
  }, [client, userId, status]);
  return detail;
}
export function useMessageHistory(userId: string, id: string) {
  return useInfiniteQuery({
    queryKey: chatKeys(userId).history(id),
    enabled: !!id,
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) =>
      chatApi.history(id, { before: pageParam, limit: 30 }, signal),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}
