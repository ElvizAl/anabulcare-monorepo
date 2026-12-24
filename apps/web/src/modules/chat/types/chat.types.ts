import type { PublicResultData } from "../api/consultation-response";

export type ChatConversation = {
  id: string;
  title: string;
  updatedAt: string;
  catId: string | null;
  pinnedAt: string | null;
  archivedAt: string | null;
  catName: string | null;
  photoUrl?: string;
};

export type ChatToolPart = {
  id: string;
  type: "tool";
  toolName: string;
  state: "running" | "output-available" | "error";
  output?: unknown;
};

export type ChatTextPart = {
  id?: string;
  type: "text";
  text: string;
};

export type ChatMessagePart = ChatToolPart | ChatTextPart;

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  parts: ReadonlyArray<ChatMessagePart>;
  citations?: Citation[];
  result?: PublicResultData;
};

export type ChatInteractionQuestion = {
  id: string;
  text: string;
  choices?: ReadonlyArray<{ label: string; value: string }>;
  allowCustom?: boolean;
};

export type ChatInteractionRequest = {
  id: string;
  type: "tool-question";
  questions: ReadonlyArray<ChatInteractionQuestion>;
  expiresAt?: string;
};

export type ChatInteractionResponse = {
  type: "tool-question";
  answers: ReadonlyArray<{ questionId: string; value: string }>;
};

export type ChatMode = "GENERAL" | "CONSULTATION";

export type TitleStatus = "PENDING" | "GENERATING" | "GENERATED" | "MANUAL" | "FAILED";

export type Conversation = {
  id: string;
  title: string;
  mode: ChatMode;
  catId: string | null;

  pinnedAt: string | null;
  archivedAt: string | null;

  lastMessageAt: string;
  createdAt: string;
};

export type ConversationDetail = Conversation & {
  titleStatus: TitleStatus;
  updatedAt: string;

  cat: {
    id: string;
    name: string;
  } | null;
};

export type Citation = {
  id: string;
  index: number;
  title: string;
  urls: string[];
};

export type ChatHistoryMessage = {
  toolCalls?: { toolName: string; failed: boolean }[];
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  createdAt: string;
};

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
};

export type ConversationListResponse = {
  data: Conversation[];
  pagination: Pagination;
};

export type MessageHistoryResponse = {
  data: ChatHistoryMessage[];
  nextCursor: number | null;
};

export type ConversationFilters = {
  q?: string;
  archived?: boolean;
  limit?: number;
};

export type ListConversationParams = ConversationFilters & {
  page?: number;
};

export type MessageHistoryParams = {
  limit?: number;
  before?: number;
};

export type CreateConversationInput = {
  mode: ChatMode;
  catId?: string;
};

export type RenameConversationInput = {
  id: string;
  title: string;
};

export type PinConversationInput = {
  id: string;
  pinned: boolean;
};

export type ArchiveConversationInput = {
  id: string;
  archived: boolean;
};

export type DeleteConversationResponse = {
  message: string;
};

export type DeleteAllConversationsResponse = {
  message: string;
  count: number;
};

export type StopRunResponse = {
  stopped: boolean;
};

export type ChatAction =
  | { type: "rename"; id: string; title: string }
  | { type: "pin"; id: string; pinned: boolean }
  | { type: "archive"; id: string; archived: boolean }
  | { type: "remove"; id: string }
  | { type: "removeAll" };
