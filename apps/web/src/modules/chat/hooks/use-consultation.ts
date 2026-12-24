import { chatKeys, useConversations, useConversation, useMessageHistory } from "./chat.query";
import { useChatMutations } from "./chat.mutation";
import { useDebounce } from "./use-debounce";
import type { ChatAction } from "../types/chat.types";
import { useRef, useState, useEffect } from "react";
import { useChat } from "@anvia/react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { chatApi } from "../api/chat.api";
import { createChatTransport } from "../api/chat.transport";
import type { ChatHistoryMessage, ChatMessage, Citation } from "../types/chat.types";

function toolParts(calls: ChatHistoryMessage["toolCalls"]) {
  return (calls ?? []).map(({ toolName, failed }, index) => ({
    id: String(index),
    type: "tool" as const,
    toolName,
    state: failed ? ("error" as const) : ("output-available" as const),
  }));
}

export function useConsultation(userId: string) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState("");
  const running = useRef<AbortController | null>(null);
  const [session] = useState(() => {
    let id = "";
    return {
      transport: createChatTransport(() => id),
      select(value: string) {
        id = value;
      },
      getId() {
        return id;
      },
    };
  });
  const runId = useRef<string | null>(null);
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const q = useDebounce(search.trim());
  const keys = chatKeys(userId);
  const mutations = useChatMutations(userId);
  const conversations = useConversations(userId, { archived, q: q || undefined });
  const detail = useConversation(userId, activeId ?? "");
  const history = useMessageHistory(userId, activeId ?? "");
  const chat = useChat({
    transport: session.transport,
    maxRetainedEvents: 100,
    onEvent(event) {
      if (event.type === "run_start") runId.current = event.runId;
      if (event.type === "data" && event.name === "activity" && typeof event.data === "string")
        setActivity(event.data);
      if (event.type === "run_end") {
        runId.current = null;
        if (event.status === "blocked") toast.error("Jawaban tidak lolos pemeriksaan.");
      }
    },
    onError() {
      if (!running.current?.signal.aborted) toast.error("Pesan gagal diproses. Silakan coba lagi.");
    },
  });
  const messages: ChatMessage[] = (
    history.data?.pages.reduceRight<ChatHistoryMessage[]>((items, page) => {
      items.push(...page.data);
      return items;
    }, []) ?? []
  ).map((m) => ({
    id: m.id,
    role: m.role,
    text: m.content,
    citations: m.citations,
    parts: toolParts(m.toolCalls),
  }));
  for (const m of chat.messages) {
    if (m.role !== "assistant" && m.role !== "user") continue;
    const text = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
    messages.push({
      id: m.id,
      role: m.role,
      text,
      parts: toolParts(m.metadata?.toolCalls as ChatHistoryMessage["toolCalls"]),
      citations: m.metadata?.citations as Citation[] | undefined,
    });
  }
  useEffect(
    () => () => {
      running.current?.abort();
    },
    [],
  );
  function select(id: string | null) {
    if (running.current || changing || id === activeId) return;
    chat.setMessages([]);
    if (id) client.removeQueries({ queryKey: keys.history(id) });
    setActiveId(id);
  }
  function stop() {
    running.current?.abort();
    chat.stop();
    if (runId.current)
      void chatApi
        .stop(session.getId(), runId.current)
        .catch(() => toast.error("Gagal menghentikan proses di server."));
  }
  async function run(input: { message: string; catId?: string }) {
    if (changing || running.current) return false;
    const controller = new AbortController();
    running.current = controller;
    setBusy(true);
    try {
      let id = activeId;
      if (!id) {
        const created = await mutations.create.mutateAsync({
          input: { catId: input.catId, mode: "GENERAL" },
          signal: controller.signal,
        });
        controller.signal.throwIfAborted();
        id = created.id;
        setArchived(false);
        setSearch("");
        client.setQueryData(keys.history(id), {
          pages: [{ data: [], nextCursor: null }],
          pageParams: [undefined],
        });
        setActiveId(id);
      }
      session.select(id);
      await chat.sendMessage({ text: input.message });
      return true;
    } catch {
      if (!controller.signal.aborted) toast.error("Pesan gagal dikirim.");
      return false;
    } finally {
      running.current = null;
      runId.current = null;
      setBusy(false);
      setActivity("");
      void client.invalidateQueries({ queryKey: keys.lists });
      if (session.getId())
        void client.invalidateQueries({ queryKey: keys.detail(session.getId()) });
    }
  }
  async function change(action: ChatAction) {
    if (running.current || changing) return false;
    setChanging(true);
    try {
      switch (action.type) {
        case "rename":
          await mutations.rename.mutateAsync({ id: action.id, title: action.title });
          break;
        case "pin":
          await mutations.pin.mutateAsync({ id: action.id, pinned: action.pinned });
          break;
        case "archive":
          await mutations.archive.mutateAsync({ id: action.id, archived: action.archived });
          break;
        case "remove":
        case "removeAll": {
          const all = action.type === "removeAll";
          if (all) await mutations.removeAll.mutateAsync();
          else await mutations.remove.mutateAsync(action.id);
          if (all || action.id === activeId) {
            chat.setMessages([]);
            setActiveId(null);
          }
          if (all) {
            await client.cancelQueries({ queryKey: keys.all });
            client.removeQueries({
              queryKey: keys.all,
              predicate: (query) => query.queryKey[2] !== "list" || !query.isActive(),
            });
            client.setQueriesData(
              { queryKey: keys.lists },
              {
                pages: [
                  {
                    data: [],
                    pagination: { page: 1, hasNextPage: false, total: 0, totalPages: 0, limit: 20 },
                  },
                ],
                pageParams: [1],
              },
            );
            setSearch("");
            setArchived(false);
          } else {
            client.removeQueries({ queryKey: keys.history(action.id) });
            client.removeQueries({ queryKey: keys.detail(action.id) });
          }
          await client.invalidateQueries({ queryKey: keys.lists });
          break;
        }
      }
      return true;
    } catch {
      toast.error("Perubahan chat gagal disimpan.");
      return false;
    } finally {
      setChanging(false);
    }
  }
  return {
    activeId,
    detail,
    search,
    setSearch,
    archived,
    setArchived,
    conversations,
    history,
    messages,
    activity,
    busy,
    select,
    run,
    change,
    changing,
    stop: busy ? stop : undefined,
  };
}
