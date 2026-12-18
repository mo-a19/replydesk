import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "@/components/auth-forms";
import { card, Logo } from "@/components/ui";
import { isDemo } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  if (isDemo()) redirect("/app/inbox");
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <div className={`${card} w-full max-w-sm p-6`}>
        <Logo />
        <h1 className="mt-6 text-xl font-semibold">Sign in</h1>
        <LoginForm error={error ? "That link did not work. Please sign in, or sign up again." : undefined} />
      </div>
    </main>
  );
}
