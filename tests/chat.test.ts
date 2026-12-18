import { describe, expect, it, vi } from "vitest";
import { handleMessage, type ChatBackend } from "@/lib/chat";
import type { Conversation, Status, Turn } from "@/lib/types";

const reply: Turn = { type: "reply", text: "3 to 5 days.", citations: [{ title: "Shipping", quote: "3 to 5 days." }] };

function setup(status: Status = "ai", answer: ChatBackend["answer"] = async () => reply) {
  const conversation: Conversation = { id: "c1", status, handoffReason: null, updatedAt: "", messages: [] };
  const add = (role: "customer" | "ai", content: string) =>
    conversation.messages.push({ id: String(conversation.messages.length), role, content, citations: [], createdAt: "" });
  const backend = {
    create: vi.fn(async () => "c1"),
    load: async (_: string, token: string) => (token === "good" ? structuredClone(conversation) : null),
    addCustomerMessage: async (_: string, text: string) => void add("customer", text),
    saveTurn: async (_: string, turn: Turn) => {
      add("ai", turn.text);
      if (turn.type === "handoff") Object.assign(conversation, { status: "waiting", handoffReason: turn.reason });
    },
    reopen: async () => void (conversation.status = "ai"),
    answer: vi.fn(answer),
  } satisfies ChatBackend;
  return { backend, conversation };
}

describe("handleMessage", () => {
  it("starts a conversation and answers", async () => {
    const { backend } = setup();
    const result = await handleMessage(backend, "How long?", "good");
    expect(result?.messages.map((m) => m.role)).toEqual(["customer", "ai"]);
    expect(result?.status).toBe("ai");
  });
  it("stores nothing when the token is wrong", async () => {
    const { backend, conversation } = setup();
    expect(await handleMessage(backend, "Hi", "stolen", "c1")).toBeNull();
    expect(conversation.messages).toHaveLength(0);
  });
  it.each(["waiting", "human"] as const)("keeps the AI quiet while the status is %s", async (status) => {
    const { backend } = setup(status);
    const result = await handleMessage(backend, "Anyone there?", "good", "c1");
    expect(result?.messages.map((m) => m.role)).toEqual(["customer"]);
    expect(backend.answer).not.toHaveBeenCalled();
  });
  it("hands over without calling the AI when a rule matches", async () => {
    const { backend } = setup();
    const result = await handleMessage(backend, "Let me talk to a person", "good");
    expect(result).toMatchObject({ status: "waiting", handoffReason: "asked_for_human" });
    expect(backend.answer).not.toHaveBeenCalled();
  });
  it("hands over when the AI service fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { backend } = setup("ai", async () => { throw new Error("offline"); });
    expect(await handleMessage(backend, "How long?", "good")).toMatchObject({ status: "waiting", handoffReason: "ai_error" });
  });
  it("lets the AI answer again after a conversation was resolved", async () => {
    const { backend } = setup("resolved");
    expect((await handleMessage(backend, "One more thing", "good", "c1"))?.messages).toHaveLength(2);
  });
});
