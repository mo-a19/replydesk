"use client";

import { useActionState } from "react";
import { addDocument } from "@/app/app/actions";
import { button, card, field } from "@/components/ui";

export function DocumentForm() {
  const [state, action, pending] = useActionState(addDocument, {});
  return (
    <form action={action} className={`${card} flex flex-col gap-4 self-start p-5`}>
      <h2 className="font-semibold">Add a document</h2>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Title
        <input name="title" required maxLength={160} defaultValue={state.values?.title} placeholder="Returns policy" className={field} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Text
        <textarea name="body" required rows={9} maxLength={50_000} defaultValue={state.values?.body} placeholder="Paste the text customers should get answers from." className={field} />
      </label>
      <button className={button} disabled={pending}>{pending ? "Adding…" : "Add document"}</button>
      <p role="status" className={`text-sm ${state.error ? "text-red-ink" : "text-green-ink"}`}>
        {state.error ?? (state.done ? "Added. ReplyDesk can use it now." : "")}
      </p>
    </form>
  );
}
