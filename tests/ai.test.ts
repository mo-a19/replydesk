import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { answerFromPassages } from "@/lib/ai/answer";
import { keywordTurn } from "@/lib/ai/keyword";
import { checkRules } from "@/lib/ai/policy";
import { chunkText } from "@/lib/chunk";
import { readEnv } from "@/lib/env";
import { DEMO_DOCUMENTS } from "@/lib/store/demo-data";

const passages = [
  { title: "Shipping", content: "Standard shipping takes 3 to 5 business days." },
  { title: "Returns", content: "Return unused items within 60 days." },
];

function modelSaying(output: unknown) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(output) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  });
}
const ask = (output: unknown) =>
  answerFromPassages({ model: modelSaying(output), business: "Shop", question: "How long?", history: [], passages });

describe("checking the model's answer", () => {
  it("keeps the passage each answer cites", async () => {
    expect(await ask({ kind: "answer", answer: "3 to 5 business days.", sources: [0, 0] })).toEqual({
      type: "reply",
      text: "3 to 5 business days.",
      citations: [{ title: "Shipping", quote: passages[0].content }],
    });
  });
  it.each([
    ["no source", { kind: "answer", answer: "Two days.", sources: [] }],
    ["a source that does not exist", { kind: "answer", answer: "Two days.", sources: [9, -1] }],
    ["an empty answer", { kind: "answer", answer: " ", sources: [0] }],
    ["an unknown", { kind: "unknown", answer: "Maybe two days?", sources: [0] }],
  ])("hands over %s", async (_, output) => {
    expect(await ask(output)).toMatchObject({ type: "handoff", reason: "no_answer" });
  });
  it("never shows the model's own words for a greeting", async () => {
    const turn = await ask({ kind: "greeting", answer: "Everything is free today!", sources: [] });
    expect(turn.text).not.toContain("free");
  });
});

describe("handoff rules", () => {
  it.each([
    ["Can I talk to a human?", "asked_for_human"],
    ["agent please", "asked_for_human"],
    ["I will sue you", "legal"],
    ["This is unacceptable", "upset"],
    ["I want my money back", "refund_request"],
  ])("%s", (text, reason) => expect(checkRules(text)).toBe(reason));
  it.each(["I have an issue with my order", "What is your refund policy?", "Is the jacket safe for humans and pets?"])(
    "leaves to the AI: %s",
    (text) => expect(checkRules(text)).toBeNull(),
  );
});

describe("demo search", () => {
  const demo = DEMO_DOCUMENTS.flatMap(([title, body]) => chunkText(body).map((content) => ({ title, content })));
  it.each([
    ["How long does shipping take?", "Standard shipping takes 3 to 5 business days"],
    ["Can I return sale items?", "Final sale items"],
    ["Do you ship to Canada?", "United States and Canada"],
    ["How do I track my order?", "To track your order"],
  ])("%s", (question, expected) => expect(keywordTurn(question, demo).text).toContain(expected));
  it.each(["Do you offer gift wrapping?", "What is the capital of France?", "???"])("does not guess: %s", (question) =>
    expect(keywordTurn(question, demo)).toMatchObject({ type: "handoff", reason: "no_answer" }),
  );
});

describe("chunkText", () => {
  it("keeps a heading with its paragraph", () => {
    expect(chunkText("Returns\r\n\r\nSend it back within 60 days.")).toEqual(["Returns\nSend it back within 60 days."]);
  });
  it("splits long text without losing any", () => {
    const text = `${"Word ".repeat(150)}end. ${"x".repeat(2000)}`;
    const chunks = chunkText(text);
    expect(Math.max(...chunks.map((c) => c.length))).toBeLessThanOrEqual(900);
    expect(chunks.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
  });
  it("always returns something to search for real text", () => expect(chunkText("Just a short line")).toHaveLength(1));
});

describe("readEnv", () => {
  it("is demo mode when nothing is set", () => expect(readEnv({ OPENAI_API_KEY: "" })).toBeNull());
  it("stays in demo mode when the host adds only an OpenAI key", () => expect(readEnv({ OPENAI_API_KEY: "test" })).toBeNull());
  it("refuses a half-filled setup", () => {
    expect(() => readEnv({ SUPABASE_URL: "https://x.supabase.co", OPENAI_API_KEY: "test" })).toThrow(
      /: SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY$/,
    );
  });
});
