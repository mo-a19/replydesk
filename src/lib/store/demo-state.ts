import "server-only";
import { getStore, type Store } from "@netlify/blobs";
import { cookies } from "next/headers";
import { z } from "zod";
import { chunkText } from "@/lib/chunk";
import { DEMO_COOKIE } from "@/lib/demo-cookie";
import type { Conversation, DocumentSummary, Message, Role } from "@/lib/types";
import { DEMO_DOCUMENTS } from "./demo-data";

export type DemoConversation = Conversation & { tokenHash: string };
export type DemoState = { documents: DocumentSummary[]; conversations: DemoConversation[] };

const MAX_VISITORS = 500;
// Next.js can load this module more than once, so the map lives on globalThis.
const shared = globalThis as typeof globalThis & { replydeskDemo?: Map<string, DemoState> };
const memory = (shared.replydeskDemo ??= new Map());

/**
 * Reads the whole reply before returning it. Next.js hands out copies of each fetch reply, and
 * the storage client waits forever when it tries to discard one, for example on a missing key.
 */
const wholeFetch: typeof fetch = async (input, init) => {
  const reply = await fetch(input, { ...init, cache: "no-store" });
  const body = await reply.arrayBuffer();
  return new Response(body.byteLength ? body : null, { status: reply.status, headers: reply.headers });
};

/** Netlify runs many short-lived servers, so memory is not enough there. */
function netlifyStore(): Store | null {
  try {
    return getStore({ name: "demo", consistency: "strong", fetch: wholeFetch });
  } catch {
    return null; // Not on Netlify.
  }
}

const day = (offset = 0) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);

async function load(visitor: string): Promise<DemoState> {
  const store = netlifyStore();
  if (!store) return structuredClone(memory.get(visitor) ?? seed());
  for (const folder of [day(), day(1)]) {
    const found = await store.get(`${folder}/${visitor}`, { type: "json" });
    if (found) return found;
  }
  return seed();
}

async function save(visitor: string, state: DemoState) {
  const store = netlifyStore();
  // One folder a day, so old demo data is easy to clear: see netlify/functions/clear-demo.mts.
  if (store) return void (await store.setJSON(`${day()}/${visitor}`, state));
  // Re-inserting keeps the map ordered by last use, so the oldest is dropped first.
  memory.delete(visitor);
  memory.set(visitor, state);
  if (memory.size > MAX_VISITORS) memory.delete(memory.keys().next().value!);
}

/** Each browser gets its own demo data, so visitors never see each other's messages. */
async function visitorId() {
  return z.uuid().safeParse((await cookies()).get(DEMO_COOKIE)?.value).data;
}

export async function readDemo(): Promise<DemoState> {
  const visitor = await visitorId();
  return visitor ? load(visitor) : seed();
}

export async function changeDemo<T>(change: (state: DemoState) => T): Promise<T> {
  const visitor = await visitorId();
  const state = visitor ? await load(visitor) : seed();
  const result = change(state);
  if (visitor) await save(visitor, state);
  return result;
}

/** Ids are fixed because unsaved demo data is rebuilt on every request, and links must keep working. */
function seed(): DemoState {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const at = Date.now() - 25 * 60_000;
  const [title, body] = DEMO_DOCUMENTS[0];
  const quote = chunkText(body)[0];
  const message = (n: number, role: Role, content: string, seconds: number, citations: Message["citations"] = []): Message => ({
    id: id(n), role, content, citations, createdAt: new Date(at + seconds * 1000).toISOString(),
  });
  return {
    documents: DEMO_DOCUMENTS.map(([title, body], i) => ({ id: id(100 + i), title, body, createdAt: new Date(at).toISOString() })),
    conversations: [
      {
        id: id(1), tokenHash: "", status: "waiting", handoffReason: "no_answer",
        updatedAt: new Date(at + 90_000).toISOString(),
        messages: [
          message(10, "customer", "How long does standard shipping take?", 0),
          message(11, "ai", quote, 2, [{ title, quote }]),
          message(12, "customer", "Can I pick up my order in your store?", 88),
          message(13, "ai", "I couldn't find that in our help documents, so I won't guess. I've asked a team member, and they will reply here.", 90),
        ],
      },
    ],
  };
}
