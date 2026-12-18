import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { keywordTurn } from "@/lib/ai/keyword";
import type { ChatBackend } from "@/lib/chat";
import { chunkText } from "@/lib/chunk";
import { DEMO_COOKIE } from "@/lib/demo-cookie";
import type { Dashboard } from "@/lib/store/types";
import type { Conversation, DocumentSummary, Message, Role, Turn } from "@/lib/types";
import { DEMO_DOCUMENTS, DEMO_WORKSPACE } from "./demo-data";

type DemoConversation = Conversation & { tokenHash: string };
type DemoState = { documents: DocumentSummary[]; conversations: DemoConversation[] };

const MAX_VISITORS = 500;
const MAX_ITEMS = 50;
// Next.js can load this module more than once, so the map lives on globalThis.
const store = globalThis as typeof globalThis & { replydeskDemo?: Map<string, DemoState> };
const visitors = (store.replydeskDemo ??= new Map());

/** Each browser gets its own demo data, so visitors never see each other's messages. */
async function state(): Promise<DemoState> {
  const id = (await cookies()).get(DEMO_COOKIE)?.value;
  if (!id) return seed();
  const found = visitors.get(id) ?? seed();
  // Re-inserting keeps the map ordered by last use, so the oldest is dropped first.
  visitors.delete(id);
  visitors.set(id, found);
  if (visitors.size > MAX_VISITORS) visitors.delete(visitors.keys().next().value!);
  return found;
}

const message = (role: Role, content: string, citations: Message["citations"] = [], at = Date.now()): Message => ({
  id: randomUUID(), role, content, citations, createdAt: new Date(at).toISOString(),
});

function seed(): DemoState {
  const at = Date.now() - 25 * 60_000;
  const [shipping] = DEMO_DOCUMENTS;
  const quote = chunkText(shipping[1])[0];
  return {
    documents: DEMO_DOCUMENTS.map(([title, body]) => ({
      id: randomUUID(), title, body, createdAt: new Date(at).toISOString(),
    })),
    conversations: [
      {
        id: randomUUID(), tokenHash: "", status: "waiting", handoffReason: "no_answer",
        updatedAt: new Date(at + 90_000).toISOString(),
        messages: [
          message("customer", "How long does standard shipping take?", [], at),
          message("ai", quote, [{ title: shipping[0], quote }], at + 2_000),
          message("customer", "Can I pick up my order in your store?", [], at + 88_000),
          message("ai", "I couldn't find that in our help documents, so I won't guess. I've asked a team member, and they will reply here.", [], at + 90_000),
        ],
      },
    ],
  };
}

const find = async (id: string) => (await state()).conversations.find((c) => c.id === id);

function push(conversation: DemoConversation, next: Message) {
  conversation.messages.push(next);
  conversation.messages.splice(0, conversation.messages.length - MAX_ITEMS);
  conversation.updatedAt = next.createdAt;
}

export const demoDashboard: Dashboard = {
  workspace: DEMO_WORKSPACE,
  listDocuments: async () => [...(await state()).documents],
  async addDocument(title, body) {
    const { documents } = await state();
    if (documents.length >= MAX_ITEMS) throw new Error("The demo is limited to 50 documents.");
    documents.unshift({ id: randomUUID(), title, body, createdAt: new Date().toISOString() });
  },
  async deleteDocument(id) {
    const demo = await state();
    demo.documents = demo.documents.filter((d) => d.id !== id);
  },
  async listConversations() {
    return (await state()).conversations
      .map(({ messages, id, status, handoffReason, updatedAt }) => ({
        id, status, handoffReason, updatedAt,
        preview: messages.findLast((m) => m.role === "customer")?.content ?? "",
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  getConversation: async (id) => (await find(id)) ?? null,
  async reply(id, text) {
    const conversation = await find(id);
    if (!conversation) throw new Error("Conversation not found.");
    push(conversation, message("agent", text));
    conversation.status = "human";
  },
  async setStatus(id, status) {
    const conversation = await find(id);
    if (!conversation) throw new Error("Conversation not found.");
    conversation.status = status;
    if (status === "ai") conversation.handoffReason = null;
  },
};

export const demoChat: ChatBackend = {
  async create(tokenHash) {
    const demo = await state();
    const id = randomUUID();
    demo.conversations.unshift({
      id, tokenHash, status: "ai", handoffReason: null, updatedAt: new Date().toISOString(), messages: [],
    });
    demo.conversations.splice(MAX_ITEMS);
    return id;
  },
  async load(id, tokenHash) {
    const conversation = await find(id);
    return conversation && conversation.tokenHash === tokenHash ? structuredClone(conversation) : null;
  },
  async addCustomerMessage(id, text) {
    const conversation = await find(id);
    if (conversation) push(conversation, message("customer", text));
  },
  async saveTurn(id, turn: Turn) {
    const conversation = await find(id);
    if (conversation?.status !== "ai") return;
    push(conversation, message("ai", turn.text, turn.type === "reply" ? turn.citations : []));
    if (turn.type === "handoff") {
      conversation.status = "waiting";
      conversation.handoffReason = turn.reason;
    }
  },
  reopen: (id) => demoDashboard.setStatus(id, "ai"),
  async answer(question) {
    const { documents } = await state();
    return keywordTurn(question, documents.flatMap((d) => chunkText(d.body).map((content) => ({ title: d.title, content }))));
  },
};
