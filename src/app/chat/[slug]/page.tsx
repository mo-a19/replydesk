import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatPanel } from "@/components/chat-panel";
import { readEnv } from "@/lib/env";
import { DEMO_WORKSPACE } from "@/lib/store/demo-data";
import { findWorkspace } from "@/lib/store/live";
import { adminClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Chat", robots: { index: false } };

export default async function ChatPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const env = readEnv();
  const workspace = env ? await findWorkspace(adminClient(env), slug) : slug === DEMO_WORKSPACE.slug ? DEMO_WORKSPACE : null;
  if (!workspace) notFound();
  return <ChatPanel slug={slug} business={workspace.name} className="h-dvh" />;
}
