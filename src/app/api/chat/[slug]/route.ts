import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { handleMessage, type ChatBackend } from "@/lib/chat";
import { readEnv } from "@/lib/env";
import { demoChat } from "@/lib/store/demo";
import { DEMO_WORKSPACE } from "@/lib/store/demo-data";
import { findWorkspace, liveChat } from "@/lib/store/live";
import { adminClient } from "@/lib/supabase";
import type { Conversation } from "@/lib/types";

export const maxDuration = 60;

const token = z.string().length(43);
const body = z.object({
  message: z.string().trim().min(1).max(1000),
  conversation: z.object({ id: z.uuid(), token }).nullish(),
});

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const fail = (status: number, error: string) => Response.json({ error }, { status });

type Limit = { key: string; max: number; seconds: number };
type Context = { backend: ChatBackend; allow: (limits: Limit[]) => Promise<boolean>; workspaceId: string };

async function open(slug: string): Promise<Context | null> {
  const env = readEnv();
  if (!env) {
    return slug === DEMO_WORKSPACE.slug
      ? { backend: demoChat, allow: async () => true, workspaceId: DEMO_WORKSPACE.id }
      : null;
  }
  const db = adminClient(env);
  const workspace = await findWorkspace(db, slug);
  if (!workspace) return null;
  return {
    backend: liveChat(env, db, workspace),
    workspaceId: workspace.id,
    async allow(limits) {
      for (const { key, max, seconds } of limits) {
        const { data, error } = await db.rpc("hit_rate_limit", { p_key: key, p_limit: max, p_window_seconds: seconds });
        if (error) throw new Error(error.message);
        if (!data) return false;
      }
      return true;
    },
  };
}

/** What a visitor may see. The handoff reason stays inside the dashboard. */
const publicView = ({ status, messages }: Conversation) => ({ status, messages });

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Please enter a message of up to 1,000 characters.");
  const context = await open((await params).slug);
  if (!context) return fail(404, "This chat does not exist.");

  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const allowed = await context.allow([
    { key: `ip:${hash(`${context.workspaceId}:${ip}`)}`, max: 20, seconds: 300 },
    // An IP header can be faked on some hosts. This cap limits the cost either way.
    { key: `workspace:${context.workspaceId}`, max: 1000, seconds: 86_400 },
  ]);
  if (!allowed) return fail(429, "Too many messages right now. Please try again in a few minutes.");

  const { message, conversation } = parsed.data;
  const secret = conversation?.token ?? randomBytes(32).toString("base64url");
  const result = await handleMessage(context.backend, message, hash(secret), conversation?.id);
  if (!result) return fail(404, "This conversation has ended. Please start a new one.");
  return Response.json({ ...publicView(result), conversation: { id: result.id, token: secret } });
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  const secret = token.safeParse(request.headers.get("x-conversation-token"));
  if (!id.success || !secret.success) return fail(400, "Missing conversation.");
  const context = await open((await params).slug);
  const conversation = await context?.backend.load(id.data, hash(secret.data));
  if (!conversation) return fail(404, "This conversation has ended. Please start a new one.");
  return Response.json(publicView(conversation), { headers: { "cache-control": "no-store" } });
}
