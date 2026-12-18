import "server-only";
import { randomUUID } from "node:crypto";
import { keywordTurn } from "@/lib/ai/keyword";
import type { ChatBackend } from "@/lib/chat";
import { chunkText } from "@/lib/chunk";
import type { Dashboard } from "@/lib/store/types";
import type { Message, Role } from "@/lib/types";
import { DEMO_WORKSPACE } from "./demo-data";
import { changeDemo, readDemo, type DemoConversation, type DemoState } from "./demo-state";

const MAX_ITEMS = 50;
const MAX_BODY = 10_000;

const find = (state: DemoState, id: string) => state.conversations.find((c) => c.id === id);

function mustFind(state: DemoState, id: string) {
  const conversation = find(state, id);
  if (!conversation) throw new Error("Conversation not found.");
  return conversation;
}

function push(conversation: DemoConversation, role: Role, content: string, citations: Message["citations"] = []) {
  const createdAt = new Date().toISOString();
  conversation.messages.push({ id: randomUUID(), role, content, citations, createdAt });
  conversation.messages = conversation.messages.slice(-MAX_ITEMS);
  conversation.updatedAt = createdAt;
}

export const demoDashboard: Dashboard = {
  workspace: DEMO_WORKSPACE,
  listDocuments: async () => (await readDemo()).documents,
  addDocument: (title, body) =>
    changeDemo((state) => {
      if (state.documents.length >= MAX_ITEMS || body.length > MAX_BODY) throw new Error("Over the demo limit.");
      state.documents.unshift({ id: randomUUID(), title, body, createdAt: new Date().toISOString() });
    }),
  deleteDocument: (id) =>
    changeDemo((state) => {
      state.documents = state.documents.filter((d) => d.id !== id);
    }),
  async listConversations() {
    return (await readDemo()).conversations
      .map(({ messages, id, status, handoffReason, updatedAt }) => ({
        id, status, handoffReason, updatedAt,
        preview: messages.findLast((m) => m.role === "customer")?.content ?? "",
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  getConversation: async (id) => find(await readDemo(), id) ?? null,
  reply: (id, text) =>
    changeDemo((state) => {
      const conversation = mustFind(state, id);
      push(conversation, "agent", text);
      conversation.status = "human";
    }),
  setStatus: (id, status) =>
    changeDemo((state) => {
      const conversation = mustFind(state, id);
      conversation.status = status;
      if (status === "ai") conversation.handoffReason = null;
    }),
};

export const demoChat: ChatBackend = {
  create: (tokenHash) =>
    changeDemo((state) => {
      const id = randomUUID();
      state.conversations.unshift({
        id, tokenHash, status: "ai", handoffReason: null, updatedAt: new Date().toISOString(), messages: [],
      });
      state.conversations.splice(MAX_ITEMS);
      return id;
    }),
  async load(id, tokenHash) {
    const conversation = find(await readDemo(), id);
    return conversation?.tokenHash === tokenHash ? conversation : null;
  },
  addCustomerMessage: (id, text) => changeDemo((state) => push(mustFind(state, id), "customer", text)),
  saveTurn: (id, turn) =>
    changeDemo((state) => {
      const conversation = mustFind(state, id);
      if (conversation.status !== "ai") return;
      push(conversation, "ai", turn.text, turn.type === "reply" ? turn.citations : []);
      if (turn.type === "handoff") {
        conversation.status = "waiting";
        conversation.handoffReason = turn.reason;
      }
    }),
  reopen: (id) => demoDashboard.setStatus(id, "ai"),
  async answer(question) {
    const { documents } = await readDemo();
    return keywordTurn(question, documents.flatMap((d) => chunkText(d.body).map((content) => ({ title: d.title, content }))));
  },
};
