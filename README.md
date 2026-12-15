# ReplyDesk — AI Customer Support Agent

**Instant answers. Humans only when it matters.**

A business adds its help documents and website, and an AI agent answers
customer questions instantly — with sources — handing over to a human
whenever it is unsure.

![ReplyDesk logo](assets/replydesk-logo.png)

Design: clean white and light-gray surfaces, charcoal text, deep teal
primary — a premium support-tool look in the spirit of Linear/Intercom.

## What is in this repo

A complete, working demo product in plain HTML, CSS and JavaScript.
No build step, no dependencies.

- **Premium landing page** (white / charcoal / deep teal): sticky nav,
  hero with a browser-frame demo storefront and a live in-page chat that
  answers with citations, confidence and human handoff, trust/stats bands,
  3-step how-it-works, a "Paste your website. It learns your business."
  showcase with a working Add Website form, features bento grid,
  with/without comparison, pricing ($29 / $79 / $149, Growth highlighted),
  FAQ accordion, install snippet and charcoal final CTA/footer.
- **Customer / Agent / Admin roles**, switchable in one click, sharing one
  state saved in the browser (`localStorage`).
- **Chat widget**: suggested questions, typing indicator, answers retrieved
  from the knowledge base with source citations and confidence, honest
  fallback, handoff on low confidence / refunds / legal / angry customers /
  "talk to a human", ticket numbers, email capture and CSAT rating.
- **Knowledge base**: seeded documents (shipping, returns, refunds, sizing,
  warranty, hours, pricing), paste-text documents, Q&A pairs, and
  **Add website** — paste a link and ReplyDesk fetches the page plus up to
  9 same-domain pages through a Netlify Function, indexes the text, and
  cites the exact page URL in answers.
- **Unanswered queue + teach the AI**: teach an answer once, it replies
  correctly from then on. **Test playground** shows answer, sources and
  confidence before customers see them.
- **Agent inbox**: filters, search, transcript, AI summary, suggested
  reply, assignment, internal notes, tags, saved replies, resolve/reopen.
  **Tickets board** with SLA timers and overdue flags.
- **AI controls**: tone, greeting, guardrails, blocked words, and a
  confidence threshold that really changes handoff behaviour.
- **Widget customiser** with live preview, **team** list, **plans** with a
  usage meter and simulated upgrade, **analytics** that move with activity,
  CSV export and one-click demo reset.

## Honest demo labelling

- The demo business, **Northwind Outfitters**, is fictional. All data is
  sample data stored only in your browser (`localStorage`) — it is not
  shared between visitors or devices.
- **Demo AI** = keyword retrieval over the knowledge base. Answers genuinely
  come from the documents and pages you add — it never invents policy, and
  says so when it does not know. No external AI model is called in this
  static build, and the UI labels it as demo AI.
- **Payments are simulated.** No real charges, emails or accounts.
- The website fetch needs the Netlify Function, so it works once deployed
  on Netlify. Opened as a local file, the app says so honestly and offers
  paste-text plus a clearly labelled fictional sample website instead.
  No crawl is ever faked.

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
npx serve .
# or
python3 -m http.server 8000
```

Everything works locally except the live website fetch (see above).

## Push to GitHub

Create an empty repo named `replydesk` on GitHub first (no README), then
inside this folder:

```bash
git init
git add .
git commit -m "ReplyDesk — AI customer support agent"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/replydesk.git
git push -u origin main
```

## Deploy on Netlify

Option A — drag and drop (fastest):
1. Unzip the code zip.
2. Netlify → **Add new site → Deploy manually**.
3. Drag the extracted **folder** in (not the zip file).
4. Site configuration → change site name: try `replydesk-ai` first,
   fall back to `mo-replydesk` if taken.

Option B — from GitHub (auto-deploys on every push):
1. Push this folder to GitHub (commands above).
2. Netlify → **Add new site → Import an existing project → GitHub** →
   pick the repo. Build command: leave empty. Publish directory: `.`
   (`netlify.toml` already sets this, including the functions folder.)
3. Deploy. The Add-website feature now works through
   `/.netlify/functions/crawl`.

After deploying, test the website feature: Knowledge Base → Add website →
paste any public website link → wait for indexed → ask a question about
that site in the playground and check the citation.

## Project structure

```
index.html                  Landing page + app shell + chat widget
css/styles.css              White/charcoal/deep-teal theme, responsive
js/data.js                  Seed data + retrieval engine (also runs in Node)
js/app.js                   UI: roles, inbox, knowledge, analytics, settings
assets/replydesk-logo.png   Logo (teal/charcoal on white)
netlify/functions/crawl.js  Server-side website fetch (SSRF-guarded)
netlify.toml                Publish + functions config
```

## Production upgrade path

This static demo proves the product end to end. The production build uses
**Next.js + Supabase** (auth, Postgres, pgvector for embeddings) with
**OpenAI/Claude** chat via a server route or Netlify Function — API keys
in environment variables only, never in client code — plus Stripe billing,
Resend email, and real multi-user workspaces.

## Security notes (crawl function)

- http/https only; localhost, `.local` and private/link-local IP hosts blocked
- Redirect targets re-checked against the same blocklist
- 8-second timeout and 1.5 MB cap per page, max 10 pages
- Scripts, styles, nav/header/footer stripped before indexing
