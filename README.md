# ReplyDesk

AI customer support that answers from a business's own documents, shows its sources, and hands over to a person when it isn't sure.

Built with Next.js, TypeScript, Tailwind CSS, Supabase (Auth, Postgres, pgvector) and OpenAI.

![ReplyDesk answering a shipping question with its source, then passing an unknown question to the team](docs/screenshot.jpg)

## What it does

- **Cited answers.** Each answer links to the passage it came from.
- **No guessing.** If the documents don't cover a question, or the model cites nothing real, the customer gets a person instead.
- **Human handoff.** Requests for a person, refund demands, legal matters and upset customers skip the AI.
- **Team inbox.** Read the thread, see why it was handed over, reply, resolve, or hand it back to the AI.
- **Knowledge base.** Paste a document and it is split, embedded and searchable.
- **Website button.** One script tag adds the chat to any site.

## Run the demo

Needs Node.js 22.12 or newer. No accounts or keys.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no Supabase keys set, the app runs in a labelled demo mode:

- The shop, Northwind Outfitters, is made up.
- Answers come from **keyword search, not an AI model**.
- Each browser gets its own data. It sits in server memory, or in Netlify Blobs when hosted on Netlify, where it is cleared after a day or two.

## Run it for real

1. Create a Supabase project. Run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) in its SQL editor.
2. In Supabase, open Authentication, then URL Configuration. Set your site URL and add `https://your-site/auth/callback` as a redirect URL.
3. Copy `.env.example` to `.env.local` and fill in all four keys.
4. Run `npm run dev`, create an account, name the workspace and add a document.

The secret keys are only read on the server. If you set some Supabase keys but miss one of the four, the app stops with an error instead of falling back to the demo.

## How an answer is made

```
Customer message
  -> rate limit
  -> handoff rules (no AI call)
  -> embed the question, find the 6 closest passages in this workspace
  -> model returns { kind, answer, sources }
  -> check: is it an answer, and does it cite a passage we sent?
       yes -> reply with citations
       no  -> hand over to a person
```

Replies are not streamed. The check has to finish before a customer sees any text.

## Design decisions

| Decision | Reason |
| --- | --- |
| Row level security on every table | The database keeps workspaces apart, even if a query in the app is wrong. |
| Visitors never reach the database | Chat goes through one API route. Each conversation has a secret token, and only its hash is stored. |
| No vector index yet | Search covers one workspace at a time, where an exact scan is fast and misses nothing. The migration says when to add one. |
| AI replies only save while the AI owns the chat | If an agent takes over while the model is thinking, the late AI answer is dropped. |
| Inbox and chat poll every few seconds | Simple and dependable. Supabase Realtime is the next step for larger teams. |

## Tests

```bash
npm test
```

The schema tests run the real migration in an in-process Postgres with pgvector. They check that one workspace cannot read or write another's data, and that visitors have no direct access. The rest cover answer checks, handoff rules, chat flow and text splitting. CI runs lint, type checks, tests and a production build.

## Project structure

```
src/app/            Pages, server actions and the chat API
src/components/     Chat, inbox and form components
src/lib/ai/         Handoff rules, answer checking, demo search
src/lib/store/      Demo (memory) and live (Supabase, OpenAI) storage
supabase/           Database schema and security rules
public/widget.js    The button businesses add to their site
tests/
```

## Not built yet

Website import, inviting teammates, email alerts for handoffs, analytics and billing.
