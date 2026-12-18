"use client";

import { useActionState } from "react";
import { createWorkspace, signIn, type AuthState } from "@/app/login/actions";
import { button, buttonQuiet, field } from "@/components/ui";

const label = "flex flex-col gap-1.5 text-sm font-medium";

function Result({ state }: { state: AuthState }) {
  return <p role="status" className={`text-sm ${state.error ? "text-red-ink" : "text-green-ink"}`}>{state.error ?? state.notice}</p>;
}

export function LoginForm({ error }: { error?: string }) {
  const [state, action, pending] = useActionState(signIn, { error });
  return (
    <form action={action} className="mt-6 flex flex-col gap-4">
      <label className={label}>Email<input name="email" type="email" required autoComplete="email" defaultValue={state.email} className={field} /></label>
      <label className={label}>Password<input name="password" type="password" required minLength={8} autoComplete="current-password" className={field} /></label>
      <button className={button} disabled={pending}>Sign in</button>
      <button name="intent" value="sign-up" className={buttonQuiet} disabled={pending}>Create an account</button>
      <Result state={state} />
    </form>
  );
}

export function WorkspaceForm() {
  const [state, action, pending] = useActionState(createWorkspace, {});
  return (
    <form action={action} className="mt-6 flex flex-col gap-4">
      <label className={label}>Business name<input name="name" required maxLength={80} autoComplete="organization" className={field} /></label>
      <button className={button} disabled={pending}>Continue</button>
      <Result state={state} />
    </form>
  );
}
