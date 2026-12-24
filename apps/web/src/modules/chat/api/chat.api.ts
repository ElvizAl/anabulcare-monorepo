import { apiClient as api } from "@/shared/lib/api-client";
import type {
  Conversation,
  ConversationDetail,
  ConversationListResponse,
  ListConversationParams,
  MessageHistoryResponse,
  MessageHistoryParams,
  CreateConversationInput,
  RenameConversationInput,
  PinConversationInput,
  ArchiveConversationInput,
  DeleteConversationResponse,
  DeleteAllConversationsResponse,
  StopRunResponse,
} from "../types/chat.types";

const base = "/v1/conversations";
type Result<T> = { data: T };
export const chatApi = {
  async list(params: ListConversationParams, signal: AbortSignal) {
    return (await api.get<Result<ConversationListResponse>>(base, { params, signal })).data.data;
  },
  async detail(id: string, signal: AbortSignal) {
    return (await api.get<Result<ConversationDetail>>(base + "/" + id, { signal })).data.data;
  },
  async history(id: string, params: MessageHistoryParams, signal: AbortSignal) {
    return (
      await api.get<MessageHistoryResponse>(base + "/" + id + "/messages", { params, signal })
    ).data;
  },
  async create({ input, signal }: { input: CreateConversationInput; signal: AbortSignal }) {
    return (await api.post<Result<Conversation>>(base, input, { signal })).data.data;
  },
  async rename({ id, title }: RenameConversationInput) {
    return (await api.patch<Result<Conversation>>(base + "/" + id + "/title", { title })).data.data;
  },
  async pin({ id, pinned }: PinConversationInput) {
    return (await api.patch<Result<Conversation>>(base + "/" + id + "/pin", { pinned })).data.data;
  },
  async archive({ id, archived }: ArchiveConversationInput) {
    return (await api.patch<Result<Conversation>>(base + "/" + id + "/archive", { archived })).data
      .data;
  },
  async remove(id: string) {
    return (await api.delete<Result<DeleteConversationResponse>>(base + "/" + id)).data.data;
  },
  async removeAll() {
    return (
      await api.delete<Result<DeleteAllConversationsResponse>>(base, { data: { confirm: true } })
    ).data.data;
  },
  async stop(id: string, runId: string) {
    return (await api.post<StopRunResponse>(base + "/" + id + "/runs/" + runId + "/stop")).data;
  },
};
