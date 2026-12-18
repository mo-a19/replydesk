import Image from "next/image";
import type { HandoffReason, Status } from "@/lib/types";

export const button =
  "inline-flex min-h-10 items-center justify-center rounded-lg bg-teal px-4 text-sm font-semibold text-white hover:bg-teal-dark disabled:opacity-60";
export const buttonQuiet =
  "inline-flex min-h-10 items-center justify-center rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-teal hover:text-teal disabled:opacity-60";
export const field =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base text-ink placeholder:text-muted sm:text-sm";
export const card = "rounded-xl border border-line bg-white";

export function Logo() {
  return (
    <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <Image src="/replydesk-logo.png" alt="" width={30} height={30} className="rounded-md" priority />
      ReplyDesk
    </span>
  );
}

const STATUS: Record<Status, [label: string, style: string]> = {
  waiting: ["Needs a person", "bg-amber-tint text-amber-ink"],
  human: ["With your team", "bg-teal-tint text-teal-dark"],
  ai: ["AI answering", "bg-canvas text-muted"],
  resolved: ["Resolved", "bg-green-tint text-green-ink"],
};
export function StatusBadge({ status }: { status: Status }) {
  const [label, style] = STATUS[status];
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${style}`}>{label}</span>;
}

export const REASON: Record<HandoffReason, string> = {
  asked_for_human: "The customer asked for a person.",
  legal: "The customer mentioned a legal matter.",
  upset: "The customer sounds upset.",
  refund_request: "The customer wants their money back.",
  no_answer: "Your documents don't answer this question.",
  ai_error: "The AI service failed to answer.",
};

export function DemoNotice() {
  return (
    <p className="border-b border-line bg-teal-tint px-4 py-2 text-center text-sm text-teal-dark">
      Demo: a made-up shop, keyword search instead of an AI model, and data only you can see.
    </p>
  );
}
