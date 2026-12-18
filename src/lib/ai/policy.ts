import type { HandoffReason, Turn } from "@/lib/types";

const RULES: [HandoffReason, RegExp][] = [
  ["asked_for_human", /\b(real|live|actual) (person|human|agent)\b|\b(talk|speak|chat) (to|with) (a |an |the )?(human|person|someone|somebody|agent|representative|rep|manager)\b|^\W*(human|agent|representative)( please)?\W*$/i],
  ["legal", /\b(lawyer|attorney|lawsuit|sue|suing|legal action|small claims)\b/i],
  ["upset", /\b(furious|disgusting|unacceptable|outrageous|ridiculous|worst|scam|scammed|fraud|fed up)\b/i],
  // A question about the refund policy is fine. Asking for money back needs a person.
  ["refund_request", /\b(refund me|refund my|want (a|my) refund|give me (a|my) refund|where is my refund|money back now|want my money back|chargeback)\b/i],
];

const HANDOFF_TEXT: Record<HandoffReason, string> = {
  asked_for_human: "Of course. I've asked a team member to join, and they will reply here.",
  legal: "This needs a person. I've passed it to the team, and they will reply here.",
  upset: "I'm sorry this has been frustrating. I've asked a team member to take over, and they will reply here.",
  refund_request: "A team member needs to handle your refund. I've passed this on, and they will reply here.",
  no_answer: "I couldn't find that in our help documents, so I won't guess. I've asked a team member, and they will reply here.",
  ai_error: "I'm having trouble answering right now. I've asked a team member, and they will reply here.",
};

export const GREETING = "Hello! What can I help you with today?";

export const handoff = (reason: HandoffReason): Turn => ({ type: "handoff", reason, text: HANDOFF_TEXT[reason] });

/** Messages that go straight to a person, before any AI model is called. */
export function checkRules(message: string): HandoffReason | null {
  return RULES.find(([, pattern]) => pattern.test(message))?.[0] ?? null;
}
