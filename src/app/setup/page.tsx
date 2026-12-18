import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { WorkspaceForm } from "@/components/auth-forms";
import { card, Logo } from "@/components/ui";
import { readEnv } from "@/lib/env";
import { userClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Set up" };

export default async function SetupPage() {
  await connection();
  const env = readEnv();
  if (!env) redirect("/app/inbox");
  const { data } = await (await userClient(env)).auth.getClaims();
  if (!data?.claims) redirect("/login");
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <div className={`${card} w-full max-w-sm p-6`}>
        <Logo />
        <h1 className="mt-6 text-xl font-semibold">Name your workspace</h1>
        <p className="mt-1 text-sm text-muted">Customers see this name at the top of the chat.</p>
        <WorkspaceForm />
      </div>
    </main>
  );
}
