import Link from "next/link";
import { connection } from "next/server";
import { ChatPanel } from "@/components/chat-panel";
import { button, buttonQuiet, card, DemoNotice, Logo } from "@/components/ui";
import { isDemo } from "@/lib/env";
import { DEMO_WORKSPACE } from "@/lib/store/demo-data";

const POINTS = [
  ["Shows where each answer came from", "Every answer links to the passage it used, so customers and your team can check it."],
  ["Says when it doesn't know", "If your documents don't cover a question, ReplyDesk passes it on. It doesn't guess."],
  ["Knows when to step aside", "Refund requests, legal matters and upset customers go straight to your team."],
];

export default async function Home() {
  await connection();
  const demo = isDemo();
  return (
    <>
      {demo && <DemoNotice />}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <Link href="/app/inbox" className={buttonQuiet}>{demo ? "Open team inbox" : "Sign in"}</Link>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-20">
        <div className={`grid items-center gap-12 py-10 lg:py-16 ${demo ? "lg:grid-cols-[1fr_26rem]" : ""}`}>
          <div className="max-w-xl">
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Customer support that answers from your own documents
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted">
              Add your help pages. ReplyDesk answers customers from them, shows its sources, and brings in a person when it isn&apos;t sure.
            </p>
            <Link href="/app/inbox" className={`${button} mt-7`}>{demo ? "See the team inbox" : "Get started"}</Link>
          </div>
          {demo && (
            <ChatPanel
              slug={DEMO_WORKSPACE.slug}
              business={DEMO_WORKSPACE.name}
              suggestions={["How long does shipping take?", "Can I return sale items?", "Do you offer gift wrapping?"]}
              className="h-[32rem] rounded-2xl border border-line shadow-lg shadow-ink/5"
            />
          )}
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {POINTS.map(([title, text]) => (
            <li key={title} className={`${card} p-5`}>
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
