"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { StatusBadge } from "@/components/ui";
import type { ConversationSummary } from "@/lib/types";

export function ConversationList({ conversations }: { conversations: ConversationSummary[] }) {
  const { id } = useParams<{ id?: string }>();
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), 8000);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <section aria-label="Conversations" className={`min-h-0 overflow-y-auto border-line bg-white md:block md:border-r ${id ? "hidden" : ""}`}>
      <h1 className="border-b border-line px-4 py-3 font-semibold">Inbox</h1>
      {!conversations.length && (
        <p className="p-4 text-sm text-muted">No conversations yet. They appear here as soon as a customer sends a message.</p>
      )}
      <ul>
        {conversations.map((c) => (
          <li key={c.id} className="border-b border-line">
            <Link href={`/app/inbox/${c.id}`} aria-current={c.id === id ? "page" : undefined}
              className={`flex flex-col items-start gap-2 px-4 py-3 ${c.id === id ? "bg-teal-tint" : "hover:bg-canvas"}`}>
              <span className="line-clamp-2 text-sm wrap-anywhere">{c.preview || "New conversation"}</span>
              <StatusBadge status={c.status} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
