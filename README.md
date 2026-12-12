# Kalibri Studios — AI Assistant Chatbot Platform

A multi-tenant SaaS platform that gives any business an embeddable AI chat widget backed by
its own knowledge base, plus a dashboard for the conversations and leads the widget captures.

One `<script>` tag on the client's site renders the widget. The widget talks to a Python
LangGraph agent that classifies intent, retrieves answers from that client's knowledge base
via pgvector, collects visitor contact details, and routes the visitor toward a booking or a
callback. Everything about the business — name, description, services, booking link, brand
color, logo, business hours — is loaded from the database per request. There is no hardcoded
business, industry, or booking URL anywhere in the codebase.

> **Status: retired (December 2026).** This ran in production on Vercel + Railway + Supabase;
> those environments have been torn down and the repo is now a read-only reference. The code
> still runs end-to-end locally against a fresh Supabase project — see
> [Running it locally](#running-it-locally).

---

## Architecture

```
Client website
  └─ <script src=".../widget/kalibri-widget.js" data-widget-key="...">
         │  shadow-DOM widget, no npm install, no API URL to configure
         ▼
  Next.js app (App Router)                Python service (FastAPI)
  ├─ /widget/kalibri-widget.js  ─────────► POST /chat
  │    serves widget JS, injects API URL   GET  /widget-config
  ├─ /dashboard/*  client dashboard        GET  /session/{id}/messages
  ├─ /admin/*      internal admin          POST /kb/ingest
  └─ /auth/*       Supabase Auth                 │
         │                                       │
         └──────────────► Supabase ◄─────────────┘
                 PostgreSQL + pgvector + Auth + Storage
          (Next.js reads via publishable key + RLS;
           the agent writes via service role key)
```

### Agent graph (LangGraph)

```
START
  └─► load_client_config          loads the client's profile by widget_key
        ├─ widget_enabled = false ─► END
        └─► classify_intent        about_company | service_inquiry | general_question
              │                    off_topic | booking | talk_to_human | booking_clicked
              ├─ about_company / service_inquiry ─► rag_search ─────┐
              ├─ general_question / off_topic ─────────────────────►├─► generate_response
              └─ booking / talk_to_human ─► collect_contact_info ──┘        │
                                                                            ▼
                                                                    log_to_supabase ─► END
```

- **`rag_search`** embeds the query with `text-embedding-3-small` and calls a
  `match_knowledge_chunks` SQL function (pgvector cosine similarity, top-5, 0.5 threshold)
  scoped to the client. It also extracts the `service_topic` the visitor asked about by
  matching against the client's own `services_offered`.
- **`collect_contact_info`** re-derives name / phone / email from the full transcript on every
  turn and asks for one missing field at a time. When all three land, it fires a lead
  notification email (Resend, off the event loop via `asyncio.to_thread`).
- **`log_to_supabase`** upserts the session, appends the transcript and a per-node event row.
  Session `outcome` is monotonic — it reads the prior outcome and never downgrades it
  (`contact_captured > partial_contact > booking_link_sent > abandoned`). Intent tracks the
  *topic* the visitor asked about; a later "talk to a human" is recorded as an *action*
  (`action_outcome`) rather than overwriting the topic.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4, shadcn/ui |
| Auth | Supabase Auth (SSR cookies, RLS, role-gated admin) |
| Database | Supabase PostgreSQL + pgvector |
| Agent | Python, LangGraph, FastAPI |
| RAG | LangChain + OpenAI `text-embedding-3-small`, chat via `gpt-4o` |
| Email | Resend |
| Hosting | Vercel (app) + Railway (agent) |

---

## What's in it

**Embeddable widget** — single script tag, built entirely in a shadow DOM so host-page CSS
can't leak in. Fetches its own theme (`primary_color`, `logo_url`, `business_name`) on load,
silently renders nothing when the client has the widget switched off, generates its session id
client-side and stores it in `sessionStorage` so each visit is one session and one lead record.
When the agent returns a booking link it strips the URL from the message text and renders a
styled CTA button, then reports the click back to the agent as its own event.

**Client dashboard** — conversation list with filters, full transcript view with per-session
outcome and lead-status controls, leads view, analytics (intent breakdown, outcome cards,
service-topic breakdown, volume over time), widget settings (theme, logo upload, booking URL,
notification email, business hours), install snippet with platform-specific instructions, and
knowledge-base management (upload text / PDF / URL, see ingestion status, delete with cascade).

**Admin surface** — role-gated at the server layer: client list with CSV and PDF export,
client and user detail, cross-client session monitoring, internal notes.

**Onboarding** — collects everything the agent needs to be that business's assistant, so a new
client is live without a code change.

---

## Layout

```
src/
  app/
    widget/kalibri-widget.js/route.ts   widget JS, API URL injected server-side
    dashboard/(app)/                    client dashboard (shared layout)
    dashboard/onboarding/               onboarding flow
    admin/                              internal admin (admin role only)
    api/                                register, reset email, onboarding upsert, PDF export
    auth/                               Supabase Auth callback + reset
  components/                           ui/, auth/, admin/, chat-widget/, layout/
  lib/supabase/                         browser / client / server / admin clients
  proxy.ts                              Next.js 16 middleware entry point

chatbot/
  main.py                               FastAPI entrypoint
  agent/graph.py  agent/nodes.py  agent/state.py
  rag/retriever.py  rag/embedder.py
  db/supabase_client.py

supabase/migrations/                    10 SQL migrations
public/widget-test.html                 fake client site for testing the widget locally
CLAUDE.md                               full architecture + behavior spec
```

`CLAUDE.md` is the spec this was built against — every table, column, node, intent, and
routing rule, written before and maintained alongside the code.

---

## Running it locally

Needs Node 20+, Python 3.11+, a Supabase project, and an OpenAI API key.

**1. Database**

```bash
supabase link --project-ref <your-project-ref>
supabase db push          # applies supabase/migrations/
```

`20260505_knowledge_base_tables.sql` enables pgvector and creates the knowledge-base tables
plus the `match_knowledge_chunks` similarity function.

**Caveat:** the core tables (`profiles`, `chat_sessions`, `chat_messages`, `chat_events`,
`admin_notes`) were originally created through the Supabase dashboard rather than a migration,
so there is no baseline migration for them in this repo — the migration files only ALTER them.
Their full column list and semantics are documented in [CLAUDE.md](CLAUDE.md#database-schema)
if you want to recreate them.

**2. Next.js app**

```bash
cp .env.local.example .env.local    # fill in Supabase + Resend values
npm install
npm run dev                         # http://localhost:3000
```

**3. Python agent**

```bash
cd chatbot
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                # fill in Supabase + OpenAI values
python -m uvicorn main:app --reload --port 8000
```

With `NEXT_PUBLIC_CHATBOT_API_URL=http://localhost:8000` the dashboard and widget both point
at the local agent.

**4. Try the widget**

Register at `localhost:3000`, finish onboarding, upload a knowledge-base document, copy your
`widget_key` from the install page, paste it into `public/widget-test.html`, and open
`http://localhost:3000/widget-test.html`.

### Environment variables

| Next.js (`.env.local`) | |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | client-side key (Supabase SSR uses the publishable key, not the legacy anon key) |
| `SUPABASE_SERVICE_ROLE_KEY` | server-side only |
| `NEXT_PUBLIC_APP_URL` | app origin, used in the embed snippet and auth redirects |
| `NEXT_PUBLIC_CHATBOT_API_URL` | Python agent URL |
| `RESEND_API_KEY`, `EMAIL_FROM` | registration + password-reset email |

| Python (`chatbot/.env`) | |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | trusted backend, intentionally bypasses RLS |
| `OPENAI_API_KEY` | embeddings + chat |
| `CHAT_MODEL` | optional, defaults to `gpt-4o` |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional, lead notification alerts |

---

## Design decisions worth calling out

- **Zero hardcoded business context.** Identity, services, and booking URL are read from
  `profiles` per request and injected into the system prompt at runtime, so one deployment
  serves any number of businesses in any industry.
- **Public endpoints authenticated by `widget_key`.** `POST /chat` and `GET /widget-config`
  have to be callable from any client's page, so the widget key is a public identifier that
  scopes config and attribution — never a secret, and never the thing guarding writes.
- **Two trust boundaries, two keys.** Next.js reads with the publishable key under RLS; the
  agent writes with the service role key and deliberately bypasses RLS as a trusted backend.
- **Topic and action are separate columns.** Conflating "what they asked about" with "what
  they did" made the analytics lie — a visitor who asked about a service and then requested a
  human was being counted only as the latter.
- **Monotonic outcomes.** Intent can be reclassified on a later turn, so the session outcome is
  compared against the stored value on every upsert and only ever moves up.
- **Shadow DOM widget served by a route handler.** Serving the widget JS from a Next.js route
  lets the API URL be injected server-side, so clients install one script tag with no
  configuration and nothing internal is baked into client-facing code.

## Known gaps at retirement

- SMS alerts were never wired up — `profiles.sms_alert_number` exists and
  `notification_preference` accepts `sms`, but email is the only delivery path.
- The agent's CORS policy allows all origins; it was intended to be restricted to clients'
  registered domains.
- No baseline migration for the core tables (see the caveat above) — the schema history starts
  mid-stream.
