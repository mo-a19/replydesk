import { GREETING, handoff } from "@/lib/ai/policy";
import type { Passage, Turn } from "@/lib/types";

// Demo mode only: word matching, no AI model.
const STOP = new Set(
  ("a an the is are was be do does did how what when where who why can could i you your we our us to of in on for " +
    "and or if it this that with from at my me please tell about have has will would should there get need want " +
    "know much many long take any").split(" "),
);

function stem(word: string) {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w.replace(/([bdgmnprt])\1$/, "$1");
}

const terms = (text: string) =>
  [...new Set((text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map(stem))];

export function keywordTurn(question: string, passages: Passage[]): Turn {
  if (/^\W*(hi|hello|hey|good (morning|afternoon|evening))( there)?\W*$/i.test(question)) {
    return { type: "reply", text: GREETING, citations: [] };
  }
  const wanted = terms(question);
  const indexed = passages.map((p) => ({ p, title: new Set(terms(p.title)), body: new Set(terms(p.content)) }));
  const rarity = (t: string) =>
    Math.log(1 + indexed.length / (1 + indexed.filter((x) => x.body.has(t) || x.title.has(t)).length));

  let best: { passage: Passage; score: number; coverage: number } | null = null;
  for (const { p, title, body } of indexed) {
    const hits = wanted.filter((t) => body.has(t) || title.has(t));
    const score = hits.reduce((sum, t) => sum + rarity(t) * ((body.has(t) ? 1 : 0) + (title.has(t) ? 0.8 : 0)), 0);
    if (hits.length && score > (best?.score ?? 0)) best = { passage: p, score, coverage: hits.length / wanted.length };
  }
  if (!best || best.coverage < 0.6) return handoff("no_answer");
  const { title, content } = best.passage;
  return { type: "reply", text: content, citations: [{ title, quote: content }] };
}
