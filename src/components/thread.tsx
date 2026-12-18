import type { Message } from "@/lib/types";

export function Thread({ messages, viewer }: { messages: Message[]; viewer: "customer" | "agent" }) {
  return messages.map((m) => {
    const mine = viewer === "customer" ? m.role === "customer" : m.role !== "customer";
    const name = { customer: viewer === "customer" ? "You" : "Customer", ai: "AI assistant", agent: "Support team" }[m.role];
    const tone = !mine ? "border border-line bg-white" : m.role === "ai" ? "bg-teal-tint" : "bg-teal text-white";
    return (
      <div key={m.id} className={`flex flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
        <span className="text-xs text-muted">{name}</span>
        <p className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[0.9375rem] leading-relaxed wrap-anywhere ${tone}`}>
          {m.content}
        </p>
        {m.citations.map((c, i) => (
          <details key={i} className="max-w-[88%] text-sm">
            <summary className="cursor-pointer py-1 text-teal">Source: {c.title}</summary>
            <blockquote className="border-l-2 border-teal pl-3 whitespace-pre-wrap text-muted wrap-anywhere">{c.quote}</blockquote>
          </details>
        ))}
      </div>
    );
  });
}
