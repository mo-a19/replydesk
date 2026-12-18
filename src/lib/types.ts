export type Status = "ai" | "waiting" | "human" | "resolved";
export type Role = "customer" | "ai" | "agent";
export type HandoffReason = "asked_for_human" | "legal" | "upset" | "refund_request" | "no_answer" | "ai_error";

export type Citation = { title: string; quote: string };
export type Message = {
  id: string;
  role: Role;
  content: string;
  citations: Citation[];
  createdAt: string;
};
export type ConversationSummary = {
  id: string;
  status: Status;
  handoffReason: HandoffReason | null;
  updatedAt: string;
  preview: string;
};
export type Conversation = Omit<ConversationSummary, "preview"> & { messages: Message[] };
export type DocumentSummary = { id: string; title: string; body: string; createdAt: string };
export type Workspace = { id: string; name: string; slug: string };
export type Passage = { title: string; content: string };

/** What the AI decided to do with one customer message. */
export type Turn =
  | { type: "reply"; text: string; citations: Citation[] }
  | { type: "handoff"; text: string; reason: HandoffReason };
