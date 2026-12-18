import type { Metadata } from "next";
import { ConversationList } from "@/components/conversation-list";
import { requireDashboard } from "@/lib/session";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxLayout({ children }: { children: React.ReactNode }) {
  const conversations = await (await requireDashboard()).listConversations();
  return (
    <div className="grid h-full md:grid-cols-[20rem_1fr]">
      <ConversationList conversations={conversations} />
      {children}
    </div>
  );
}
