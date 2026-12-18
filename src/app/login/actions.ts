"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readEnv } from "@/lib/env";
import { userClient } from "@/lib/supabase";

export type AuthState = { error?: string; notice?: string; email?: string };

const credentials = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters for the password."),
});

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const env = readEnv();
  if (!env) redirect("/app/inbox");
  const email = String(form.get("email") ?? "").trim();
  const parsed = credentials.safeParse({ email, password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };
  const { auth } = await userClient(env);

  if (form.get("intent") === "sign-up") {
    const origin = (await headers()).get("origin") ?? "";
    const { data, error } = await auth.signUp({ ...parsed.data, options: { emailRedirectTo: `${origin}/auth/callback` } });
    if (error) return { error: error.message, email };
    if (!data.session) return { notice: "Check your email for a link to finish signing up.", email };
  } else {
    const { error } = await auth.signInWithPassword(parsed.data);
    if (error) return { error: error.message, email };
  }
  redirect("/app/inbox");
}

export async function signOut() {
  const env = readEnv();
  if (env) await (await userClient(env)).auth.signOut();
  redirect("/");
}

export async function createWorkspace(_: AuthState, form: FormData): Promise<AuthState> {
  const env = readEnv();
  if (!env) redirect("/app/inbox");
  const name = z.string().trim().min(1).max(80).safeParse(form.get("name"));
  if (!name.success) return { error: "Enter a business name of up to 80 characters." };
  const { error } = await (await userClient(env)).rpc("create_workspace", { p_name: name.data });
  if (error) {
    console.error("Creating a workspace failed", error);
    return { error: "The workspace was not created. Please sign in again and retry." };
  }
  redirect("/app/knowledge");
}
