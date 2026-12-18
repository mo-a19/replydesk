import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { buttonQuiet, card } from "@/components/ui";
import { requireDashboard } from "@/lib/session";

export const metadata: Metadata = { title: "Install" };

export default async function InstallPage() {
  const { workspace } = await requireDashboard();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${host}`;
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Add the chat to your website</h1>
      <p className="mt-2 text-muted">Paste this line before the closing body tag on each page where you want the chat button.</p>
      <pre tabIndex={0} className={`${card} mt-5 overflow-x-auto p-4 text-sm`}>
        <code>{`<script src="${origin}/widget.js" data-workspace="${workspace.slug}"></script>`}</code>
      </pre>
      <Link href={`/chat/${workspace.slug}`} className={`${buttonQuiet} mt-5`}>Preview the chat</Link>
    </div>
  );
}
