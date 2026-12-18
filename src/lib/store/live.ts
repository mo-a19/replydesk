import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { embed, embedMany } from "ai";
import { answerFromPassages } from "@/lib/ai/answer";
import { handoff } from "@/lib/ai/policy";
import type { ChatBackend } from "@/lib/chat";
import { chunkText } from "@/lib/chunk";
import type { LiveEnv } from "@/lib/env";
import type { Dashboard } from "@/lib/store/types";
import type { Conversation, Message, Passage, Workspace } from "@/lib/types";

const EMBEDDING_MODEL = "text-embedding-3-small"; // 1536 numbers, matches the chunks table
const MIN_SIMILARITY = 0.25;

/** Supabase returns errors instead of throwing them. This makes sure none is missed. */
function must<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}

type MessageRow = { id: string; role: Message["role"]; content: string; citations: Message["citations"]; created_at: string };
const toMessage = (row: MessageRow): Message => ({
  id: row.id, role: row.role, content: row.content, citations: row.citations, createdAt: row.created_at,
});

async function loadConversation(db: SupabaseClient, workspaceId: string, id: string, tokenHash?: string): Promise<Conversation | null> {
  let query = db.from("conversations").select("id, status, handoff_reason, updated_at").eq("workspace_id", workspaceId).eq("id", id);
  if (tokenHash) query = query.eq("visitor_token_hash", tokenHash);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  // Newest first with a limit, then flipped, so long threads keep their latest messages.
  const rows = must(await db.from("messages").select("id, role, content, citations, created_at")
    .eq("workspace_id", workspaceId).eq("conversation_id", id).order("created_at", { ascending: false }).limit(200));
  return {
    id: data.id, status: data.status, handoffReason: data.handoff_reason, updatedAt: data.updated_at,
    messages: (rows as MessageRow[]).reverse().map(toMessage),
  };
}

export function liveDashboard(env: LiveEnv, db: SupabaseClient, workspace: Workspace): Dashboard {
  const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY });
  const ws = workspace.id;

  return {
    workspace,
    async listDocuments() {
      const rows = must(await db.from("documents").select("id, title, body, created_at")
        .eq("workspace_id", ws).order("created_at", { ascending: false }).limit(200));
      return rows.map((r) => ({ id: r.id, title: r.title, body: r.body, createdAt: r.created_at }));
    },
    async addDocument(title, body) {
      const chunks = chunkText(body);
      const { embeddings } = await embedMany({
        model: openai.embeddingModel(EMBEDDING_MODEL),
        values: chunks.map((content) => `${title}\n${content}`),
      });
      must(await db.rpc("add_document", {
        p_workspace_id: ws, p_title: title, p_body: body, p_source_url: null,
        p_chunks: chunks.map((content, i) => ({ content, embedding: JSON.stringify(embeddings[i]) })),
      }));
    },
    async deleteDocument(id) {
      must(await db.from("documents").delete().eq("workspace_id", ws).eq("id", id));
    },
    async listConversations() {
      const rows = must(await db.from("conversations")
        .select("id, status, handoff_reason, updated_at, messages(content, role, created_at)")
        .eq("workspace_id", ws).eq("messages.role", "customer")
        .order("updated_at", { ascending: false }).limit(100)
        .order("created_at", { referencedTable: "messages", ascending: false }).limit(1, { referencedTable: "messages" }));
      return rows.map((r) => ({
        id: r.id, status: r.status, handoffReason: r.handoff_reason, updatedAt: r.updated_at,
        preview: r.messages[0]?.content ?? "",
      }));
    },
    getConversation: (id) => loadConversation(db, ws, id),
    async reply(id, text) {
      // Take over first, so the AI cannot answer after the agent has.
      await this.setStatus(id, "human");
      must(await db.from("messages").insert({ workspace_id: ws, conversation_id: id, role: "agent", content: text }));
    },
    async setStatus(id, status) {
      const change = status === "ai" ? { status, handoff_reason: null } : { status };
      const rows = must(await db.from("conversations").update(change).eq("workspace_id", ws).eq("id", id).select("id"));
      if (!rows.length) throw new Error("Conversation not found.");
    },
  };
}

export async function findWorkspace(db: SupabaseClient, slug: string): Promise<Workspace | null> {
  const { data, error } = await db.from("workspaces").select("id, name, slug").eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Runs with the secret key, so every query filters by workspace itself. */
export function liveChat(env: LiveEnv, db: SupabaseClient, workspace: Workspace): ChatBackend {
  const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY });
  const ws = workspace.id;
  const addMessage = async (id: string, role: "customer" | "ai", content: string, citations: Message["citations"] = []) =>
    must(await db.from("messages").insert({ workspace_id: ws, conversation_id: id, role, content, citations }));

  return {
    async create(tokenHash) {
      return must(await db.from("conversations").insert({ workspace_id: ws, visitor_token_hash: tokenHash }).select("id").single()).id;
    },
    load: (id, tokenHash) => loadConversation(db, ws, id, tokenHash),
    addCustomerMessage: async (id, text) => void (await addMessage(id, "customer", text)),
    async saveTurn(id, turn) {
      const change = turn.type === "handoff" ? { status: "waiting", handoff_reason: turn.reason } : { status: "ai" };
      const owned = must(await db.from("conversations").update(change)
        .eq("workspace_id", ws).eq("id", id).eq("status", "ai").select("id"));
      if (owned.length) await addMessage(id, "ai", turn.text, turn.type === "reply" ? turn.citations : []);
    },
    async reopen(id) {
      must(await db.from("conversations").update({ status: "ai", handoff_reason: null })
        .eq("workspace_id", ws).eq("id", id).eq("status", "resolved"));
    },
    async answer(question, history) {
      // "What about boots?" only makes sense with the question before it.
      const previous = history.findLast((m) => m.role === "customer")?.content;
      const { embedding } = await embed({
        model: openai.embeddingModel(EMBEDDING_MODEL),
        value: previous ? `${previous}\n${question}` : question,
      });
      const passages = must(await db.rpc("match_chunks", {
        p_workspace_id: ws, p_embedding: JSON.stringify(embedding), p_limit: 6, p_min_similarity: MIN_SIMILARITY,
      })) as Passage[];
      // A greeting matches no document, so the model still decides. Without passages it cannot cite, so it cannot invent.
      if (!passages.length && question.length > 40) return handoff("no_answer");
      return answerFromPassages({
        model: openai(process.env.OPENAI_MODEL || "gpt-4.1-mini"),
        business: workspace.name, question, history, passages,
      });
    },
  };
}
