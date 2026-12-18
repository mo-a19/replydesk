import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { setStatus } from "@/app/app/actions";
import { ReplyForm } from "@/components/reply-form";
import { Thread } from "@/components/thread";
import { buttonQuiet, REASON, StatusBadge } from "@/components/ui";
import { requireDashboard } from "@/lib/session";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const dashboard = await requireDashboard();
  const id = z.uuid().safeParse((await params).id);
  const conversation = id.success ? await dashboard.getConversation(id.data) : null;
  if (!conversation) notFound();
  const { status, handoffReason, messages } = conversation;

  const change = (next: "ai" | "human" | "resolved", label: string) => (
    <form action={setStatus}>
      <input type="hidden" name="id" value={conversation.id} />
      <input type="hidden" name="status" value={next} />
      <button className={buttonQuiet}>{label}</button>
    </form>
  );

  return (
    <section aria-label="Conversation" className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-white px-4 py-2.5">
        <Link href="/app/inbox" className="mr-1 py-2 text-sm font-medium text-teal md:hidden">Back</Link>
        <StatusBadge status={status} />
        <div className="ml-auto flex flex-wrap gap-2">
          {status === "ai" && change("human", "Take over")}
          {status !== "ai" && change("ai", "Hand back to AI")}
          {status !== "resolved" && change("resolved", "Resolve")}
        </div>
        {status === "waiting" && handoffReason && <p className="w-full text-sm text-amber-ink">{REASON[handoffReason]}</p>}
      </header>
      <div tabIndex={0} role="region" aria-label="Messages" className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto p-4">
        <div className="mb-auto flex flex-col gap-4"><Thread messages={messages} viewer="agent" /></div>
      </div>
      <ReplyForm key={conversation.id} id={conversation.id} />
    </section>
  );
}
