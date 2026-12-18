import type { Metadata } from "next";
import { DeleteButton } from "@/components/delete-button";
import { DocumentForm } from "@/components/document-form";
import { card } from "@/components/ui";
import { requireDashboard } from "@/lib/session";

export const metadata: Metadata = { title: "Knowledge" };

export default async function KnowledgePage() {
  const documents = await (await requireDashboard()).listDocuments();
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_22rem]">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Knowledge</h1>
        <p className="mt-1 text-muted">ReplyDesk answers only from these documents.</p>
        {!documents.length && <p className={`${card} mt-5 p-5 text-muted`}>No documents yet. Add your shipping, returns or pricing page to start.</p>}
        <ul className="mt-5 flex flex-col gap-3">
          {documents.map((d) => (
            <li key={d.id} className={`${card} flex items-start gap-3 p-4`}>
              <details className="min-w-0 flex-1">
                <summary className="cursor-pointer font-medium wrap-anywhere">{d.title}</summary>
                <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap text-muted wrap-anywhere">{d.body}</p>
              </details>
              <DeleteButton id={d.id} title={d.title} />
            </li>
          ))}
        </ul>
      </section>
      <DocumentForm />
    </div>
  );
}
