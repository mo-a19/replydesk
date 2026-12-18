import type { Conversation, ConversationSummary, DocumentSummary, Workspace } from "@/lib/types";

/** Everything the signed-in dashboard can do, limited to one workspace. */
export interface Dashboard {
  workspace: Workspace;
  listDocuments(): Promise<DocumentSummary[]>;
  addDocument(title: string, body: string): Promise<void>;
  deleteDocument(id: string): Promise<void>;
  listConversations(): Promise<ConversationSummary[]>;
  getConversation(id: string): Promise<Conversation | null>;
  reply(id: string, text: string): Promise<void>;
  setStatus(id: string, status: "ai" | "human" | "resolved"): Promise<void>;
}
