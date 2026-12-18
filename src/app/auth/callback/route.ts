import { redirect } from "next/navigation";
import { readEnv } from "@/lib/env";
import { userClient } from "@/lib/supabase";

/** The link in the sign-up email lands here. */
export async function GET(request: Request) {
  const env = readEnv();
  const code = new URL(request.url).searchParams.get("code");
  if (!env || !code) redirect("/login?error=link");
  const { error } = await (await userClient(env)).auth.exchangeCodeForSession(code);
  redirect(error ? "/login?error=link" : "/app/inbox");
}
