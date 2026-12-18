"use client";

import { useFormStatus } from "react-dom";
import { deleteDocument } from "@/app/app/actions";

export function DeleteButton({ id, title }: { id: string; title: string }) {
  return (
    <form action={deleteDocument} onSubmit={(e) => {
      if (!confirm(`Delete "${title}"? ReplyDesk will stop using it in answers.`)) e.preventDefault();
    }}>
      <input type="hidden" name="id" value={id} />
      <Submit title={title} />
    </form>
  );
}

function Submit({ title }: { title: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} aria-label={`Delete ${title}`} className="px-1 text-sm text-muted hover:text-red-ink disabled:opacity-60">
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
