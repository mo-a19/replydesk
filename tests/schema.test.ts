import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs the real migration in an in-process Postgres with pgvector.
const ALICE = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";
const axis = (i: number) => `[${Array.from({ length: 1536 }, (_, n) => (n === i ? 1 : 0)).join(",")}]`;

let db: PGlite;
let aliceWs: string;
let bobWs: string;

async function as<T>(role: "anon" | "authenticated" | "service_role", user: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [user ?? ""]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

beforeAll(async () => {
  db = new PGlite({ extensions: { vector } });
  // The parts of a Supabase project that the migration relies on.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema extensions; grant usage on schema extensions to public;
    create schema auth; grant usage on schema auth to public;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    insert into auth.users values ('${ALICE}'), ('${BOB}');
  `);
  await db.exec(readFileSync("supabase/migrations/0001_init.sql", "utf8"));
  const create = async (user: string, name: string) =>
    (await as<{ id: string }>("authenticated", user, "select public.create_workspace($1) as id", [name]))[0].id;
  aliceWs = await create(ALICE, "Alice & Co.");
  bobWs = await create(BOB, "!!!");
  for (const [user, ws, i] of [[ALICE, aliceWs, 0], [BOB, bobWs, 0]] as const) {
    await as("authenticated", user, "select public.add_document($1, $2, $3, null, $4)", [
      ws, `Doc of ${user === ALICE ? "Alice" : "Bob"}`, "body",
      JSON.stringify([{ content: "near", embedding: axis(i) }, { content: "far", embedding: axis(5) }]),
    ]);
  }
});
afterAll(() => db.close());

describe("workspaces", () => {
  it("returns the same workspace when called twice", async () => {
    const [row] = await as<{ id: string }>("authenticated", ALICE, "select public.create_workspace('Again') as id");
    expect(row.id).toBe(aliceWs);
  });
  it("makes a valid slug even from a name with no letters", async () => {
    const rows = await as<{ slug: string }>("authenticated", BOB, "select slug from public.workspaces");
    expect(rows).toHaveLength(1);
    expect(rows[0].slug).toMatch(/^[a-z0-9-]{3,60}$/);
  });
});

describe("tenant isolation", () => {
  it("shows a member only their own documents", async () => {
    const rows = await as<{ title: string }>("authenticated", ALICE, "select title from public.documents");
    expect(rows.map((r) => r.title)).toEqual(["Doc of Alice"]);
  });
  it("blocks writing into another workspace", async () => {
    await expect(
      as("authenticated", ALICE, "insert into public.documents (workspace_id, title, body) values ($1, 'x', 'x')", [bobWs]),
    ).rejects.toThrow(/row-level security/);
  });
  it("blocks joining another workspace", async () => {
    await expect(
      as("authenticated", ALICE, "insert into public.members (workspace_id, user_id) values ($1, $2)", [bobWs, ALICE]),
    ).rejects.toThrow(/permission denied/);
  });
  it.each(["workspaces", "documents", "chunks", "conversations", "messages", "rate_limits"])(
    "gives anonymous visitors no access to %s",
    async (table) => {
      await expect(as("anon", null, `select * from public.${table}`)).rejects.toThrow(/permission denied/);
    },
  );
  it("searches one workspace only, best match first", async () => {
    const rows = await as<{ title: string; content: string; similarity: number }>(
      "service_role", null, "select * from public.match_chunks($1, $2::extensions.vector, 5, -1)", [aliceWs, axis(0)],
    );
    expect(rows.map((r) => [r.title, r.content])).toEqual([["Doc of Alice", "near"], ["Doc of Alice", "far"]]);
    expect(rows[0].similarity).toBeCloseTo(1);
  });
  it("drops matches below the minimum similarity", async () => {
    const rows = await as("service_role", null, "select * from public.match_chunks($1, $2::extensions.vector, 5, 0.5)", [aliceWs, axis(0)]);
    expect(rows).toHaveLength(1);
  });
});

describe("conversations", () => {
  it("lets an agent reply as an agent but never as the AI", async () => {
    const [c] = await as<{ id: string }>("service_role", null,
      "insert into public.conversations (workspace_id, visitor_token_hash) values ($1, 'h') returning id", [aliceWs]);
    const send = (user: string, role: string) => as("authenticated", user,
      "insert into public.messages (workspace_id, conversation_id, role, content) values ($1, $2, $3, 'hi')", [aliceWs, c.id, role]);
    await send(ALICE, "agent");
    await expect(send(ALICE, "ai")).rejects.toThrow(/row-level security/);
    await expect(send(BOB, "agent")).rejects.toThrow(/row-level security/);
  });
});

describe("documents and limits", () => {
  it("saves nothing when one chunk is invalid", async () => {
    await expect(as("authenticated", ALICE, "select public.add_document($1, 'Broken', 'b', null, $2)", [
      aliceWs, JSON.stringify([{ content: "ok", embedding: axis(1) }, { content: "bad", embedding: "[1,2]" }]),
    ])).rejects.toThrow(/dimensions/);
    expect(await as("authenticated", ALICE, "select 1 from public.documents where title = 'Broken'")).toHaveLength(0);
  });
  it("allows hits up to the limit, then refuses", async () => {
    const hit = async () => (await as<{ ok: boolean }>("service_role", null, "select public.hit_rate_limit('k', 2, 86400) as ok"))[0].ok;
    expect([await hit(), await hit(), await hit()]).toEqual([true, true, false]);
  });
  it("keeps the rate limiter away from signed-in users", async () => {
    await expect(as("authenticated", ALICE, "select public.hit_rate_limit('k', 2, 60)")).rejects.toThrow(/permission denied/);
  });
});
