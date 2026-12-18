import { checkRules, handoff } from "@/lib/ai/policy";
import type { Conversation, Message, Turn } from "@/lib/types";

/** The storage and AI that one customer conversation needs. Demo and live each supply one. */
export interface ChatBackend {
  create(tokenHash: string): Promise<string>;
  /** Returns null unless the token belongs to this conversation. */
  load(id: string, tokenHash: string): Promise<Conversation | null>;
  addCustomerMessage(id: string, text: string): Promise<void>;
  /** Saves the AI's turn only while the AI still owns the conversation. */
  saveTurn(id: string, turn: Turn): Promise<void>;
  reopen(id: string): Promise<void>;
  answer(question: string, history: Message[]): Promise<Turn>;
}

export async function handleMessage(
  backend: ChatBackend,
  text: string,
  tokenHash: string,
  existingId?: string,
): Promise<Conversation | null> {
  const id = existingId ?? (await backend.create(tokenHash));
  const before = await backend.load(id, tokenHash);
  if (!before) return null;

  await backend.addCustomerMessage(id, text);
  if (before.status === "resolved") await backend.reopen(id);

  // Once a person is involved the AI stays quiet.
  if (before.status === "ai" || before.status === "resolved") {
    await backend.saveTurn(id, await decide(backend, text, before.messages));
  }
  return backend.load(id, tokenHash);
}

async function decide(backend: ChatBackend, text: string, history: Message[]): Promise<Turn> {
  const rule = checkRules(text);
  if (rule) return handoff(rule);
  try {
    return await backend.answer(text, history);
  } catch (error) {
    console.error("AI answer failed", error);
    return handoff("ai_error");
  }
}
