"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireDashboard } from "@/lib/session";

export type FormState = { error?: string; done?: boolean; values?: { title: string; body: string } };

const id = z.uuid();
const documentInput = z.object({
  title: z.string().trim().min(1, "Add a title.").max(160, "Keep the title under 160 characters."),
  body: z.string().trim().min(20, "Add at least 20 characters of text.").max(50_000, "Keep each document under 50,000 characters."),
});

export async function addDocument(_: FormState, form: FormData): Promise<FormState> {
  const dashboard = await requireDashboard();
  const values = { title: String(form.get("title") ?? ""), body: String(form.get("body") ?? "") };
  const parsed = documentInput.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  try {
    await dashboard.addDocument(parsed.data.title, parsed.data.body);
  } catch (error) {
    console.error("Adding a document failed", error);
    return { error: "The document was not saved. Please try again.", values };
  }
  revalidatePath("/app/knowledge");
  return { done: true };
}

export async function deleteDocument(form: FormData) {
  const dashboard = await requireDashboard();
  await dashboard.deleteDocument(id.parse(form.get("id")));
  revalidatePath("/app/knowledge");
}

export async function sendReply(_: FormState, form: FormData): Promise<FormState> {
  const dashboard = await requireDashboard();
  const body = String(form.get("body") ?? "").trim();
  if (!body || body.length > 4000) return { error: "Write a reply of up to 4,000 characters.", values: { title: "", body } };
  try {
    await dashboard.reply(id.parse(form.get("id")), body);
  } catch (error) {
    console.error("Sending a reply failed", error);
    return { error: "Your reply was not sent. Please try again.", values: { title: "", body } };
  }
  revalidatePath("/app/inbox", "layout");
  return { done: true };
}

export async function setStatus(form: FormData) {
  const dashboard = await requireDashboard();
  await dashboard.setStatus(id.parse(form.get("id")), z.enum(["ai", "human", "resolved"]).parse(form.get("status")));
  revalidatePath("/app/inbox", "layout");
}
