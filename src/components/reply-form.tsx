"use client";

import { useActionState } from "react";
import { sendReply } from "@/app/app/actions";
import { button, field } from "@/components/ui";

export function ReplyForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(sendReply, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 border-t border-line bg-white p-3">
      <input type="hidden" name="id" value={id} />
      <textarea name="body" aria-label="Your reply" required rows={2} maxLength={4000} defaultValue={state.values?.body}
        placeholder="Reply to the customer" className={`${field} min-w-0 flex-1 resize-none`} />
      <button className={button} disabled={pending}>{pending ? "Sending…" : "Send"}</button>
      {state.error && <p role="alert" className="w-full text-sm text-red-ink">{state.error}</p>}
    </form>
  );
}
