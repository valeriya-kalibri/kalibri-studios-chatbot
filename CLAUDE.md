# CLAUDE.md — Kalibri Studios AI Chatbot Platform

## Deployment Rules

**Claude must never `git push`, deploy to Vercel, deploy to Railway, or publish anything to any external service.**
All pushes and deployments are performed by the user (Valeriya) only.
Claude's role is to prepare the code and provide the exact commands — the user runs them.

---
## Project Overview

This is a **multi-tenant SaaS platform** built by Kalibri Studios (KalibriStudios.AI). It delivers a white-label **AI Assistant Chatbot** to any business — the first deployment is Kalibri Studios' own website. Each client gets an embeddable chat widget powered by a LangGraph AI agent with RAG, plus a dashboard to view captured leads and conversations.

**This platform is industry-agnostic.** There is zero hardcoded language about any specific vertical or industry. All business identity (name, services, booking link, KB content) comes from the client's profile and knowledge base, configured during onboarding.

The chatbot's primary purpose is to:
1. Answer questions about the client's business using their knowledge base
2. Collect visitor contact information and inquiry intent
3. Gently navigate every conversation toward a booking or a callback

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14+ (App Router) |
| Styling | Tailwind CSS + existing design system |
| Auth | Supabase Auth |
| Database | Supabase (PostgreSQL + pgvector) |
| Chatbot Backend | Python, LangGraph, FastAPI |
| RAG / Embeddings | LangChain + OpenAI `text-embedding-3-small` |
| Vector Store | Supabase pgvector (`knowledge_chunks` table) |
| Session Storage | Supabase (`chat_sessions`, `chat_events`, `chat_messages`) |
| Deployment (API) | Docker / Railway / Render (Python FastAPI service) |
| Deployment (App) | Vercel |

---

## Repository Structure

```
/
├── app/                          # Next.js App Router
│   ├── (auth)/                   # Login, register, forgot password — DO NOT MODIFY
│   ├── (onboarding)/             # Onboarding flow — DO NOT MODIFY structure,
│   │                             # only add fields as specified below
│   ├── dashboard/
│   │   ├── page.tsx              # Conversation overview
│   │   ├── leads/                # Conversation list + detail view
│   │   ├── settings/             # Widget config, install instructions
│   │   └── knowledge/            # KB document upload and management
│   ├── widget/
│   │   └── kalibri-widget.js/
│   │       └── route.ts          # Next.js route handler — serves the embeddable widget JS
│   │                             # API URL injected server-side from NEXT_PUBLIC_CHATBOT_API_URL
│   └── admin/                    # Kalibri internal — client list, admin notes
│
├── components/
│   ├── shared/                   # Preserved from original app — DO NOT MODIFY
│   └── chatbot/                  # Widget preview, session viewer, message thread
│
├── lib/
│   ├── supabase/                 # Supabase client (browser + server)
│   └── api/                     # API client calls to Python backend
│
├── public/                       # Static assets only (images, favicons, etc.)
│
├── chatbot/                      # Python LangGraph backend
│   ├── main.py                   # FastAPI entrypoint
│   ├── agent/
│   │   ├── graph.py              # LangGraph StateGraph definition
│   │   ├── nodes.py              # All node functions
│   │   ├── state.py              # AgentState TypedDict
│   │   └── tools.py              # RAG tool, contact collection tool
│   ├── rag/
│   │   ├── retriever.py          # Supabase pgvector retriever
│   │   └── embedder.py           # OpenAI embedding wrapper
│   ├── db/
│   │   └── supabase_client.py    # Supabase Python client (service role)
│   └── requirements.txt
│
└── supabase/
    └── migrations/               # All SQL migration files, in order
```

---

## Database Schema

### Core tables (Step 1 migration)

**`profiles`** — one row per client, linked to `auth.users` via `id = auth.uid()`

Columns relevant to the chatbot agent (loaded at request time via `widget_key`):

```
widget_key              text    — unique token embedded in the client's script tag
widget_enabled          bool    — if false, widget silently does not render
business_name           text    — injected into agent system prompt
business_description    text    — injected into agent system prompt
services_offered        text[]  — injected into agent system prompt
booking_url             text    — the scheduling link used by the agent at runtime
                                  DEFAULT: 'https://meetings-na2.hubspot.com/kalibri/discovery-call'
sms_alert_number        text    — SMS recipient when contact info is captured
primary_color           text    — hex color used to theme the widget
business_hours          jsonb   — { mon: { open: "08:00", close: "18:00" }, ... }
website_url             text
website_platform        text
widget_install_preference text
```

**`booking_url` is never hardcoded anywhere in the codebase.** Always loaded from `profiles.booking_url` via `widget_key` at the start of each request, passed into `AgentState`, and injected into the system prompt at runtime.

**`chat_sessions`** — one row per visitor conversation

Key columns written by the agent:
```
client_id, visitor_id, session_id
inquiry_type        — 'rag_question' | 'booking' | 'talk_to_human' | 'general_question' | 'off_topic'
lead_name           — collected during talk_to_human flow
lead_phone          — collected during talk_to_human flow
lead_email          — collected during talk_to_human flow
damage_description  — stores visitor's inquiry message (column rename is a future migration)
lead_status         — 'new' | 'contacted' | 'closed' | 'lost'
action_outcome      — 'booking_link_sent' | 'callback_requested' | 'info_only'
follow_up_status
outcome             — 'contact_captured' | 'booking_link_sent' | 'abandoned'
timing              — 'business_hours' | 'after_hours'
is_ongoing          bool
notes
```

**`chat_events`** — append-only event log, one row per node execution
**`chat_messages`** — full transcript, role: `'bot'` | `'visitor'`
**`admin_notes`** — Kalibri internal notes per client

### Knowledge base tables (Step 3 migration)

```
knowledge_bases      — one KB per client
knowledge_documents  — source documents (manual text, URL, PDF)
knowledge_chunks     — chunked + embedded content, vector(1536)
knowledge_queries    — audit log of every RAG search
```

### Additional migration required

```sql
alter table profiles
  add column booking_url text
  default 'https://meetings-na2.hubspot.com/kalibri/discovery-call';
```

Run this as its own migration file after Step 1.

---

## Onboarding — What Gets Collected

The onboarding flow must collect and write these fields to `profiles`. Do not restructure the existing onboarding flow — only add the required fields to the appropriate steps.

| Field | Step | Purpose |
|---|---|---|
| `business_name` | Step 1 | Injected into agent identity |
| `business_description` | Step 1 | Injected into system prompt |
| `services_offered` | Step 1 | Injected into system prompt |
| `booking_url` | Step 2 | Agent uses at runtime — pre-filled with Kalibri default |
| `sms_alert_number` | Step 2 | SMS on contact capture |
| `website_url` | Step 2 | For install instructions |
| `website_platform` | Step 2 | For install instructions |
| `widget_install_preference` | Step 3 | 'kalibri_installs' or 'self_install' |
| `primary_color` | Step 3 | Widget theming |
| `business_hours` | Step 3 | Agent timing logic |

KB documents are uploaded post-onboarding from `/dashboard/knowledge`, not during onboarding.

---

## Chatbot Agent — LangGraph Architecture

### Agent Identity

Fully dynamic. At the start of every request, the agent loads the client's profile from Supabase using `widget_key` and builds the system prompt from it. No hardcoded business name, industry, or service list anywhere in the codebase.

### System Prompt Template (built at runtime)

```
You are a helpful AI assistant for {business_name}.

About this business:
{business_description}

Services offered:
{services_offered}

Your goals, in order of priority:
1. Answer questions about {business_name} and its services using the provided context.
2. Collect the visitor's contact information (name, phone, email) and understand
   what they need help with.
3. Guide the conversation naturally toward a booking or a callback — never pushy,
   always helpful.

Rules:
- Only answer questions related to {business_name} and its services.
- For unrelated questions (weather, news, sports, etc.): politely decline and
  redirect to what {business_name} does.
- For AI or technology questions not covered in the knowledge base: answer briefly
  in 1-2 sentences, then pivot back to {business_name}'s services.
- When a visitor asks about pricing, wants to book, or asks to speak with someone:
  provide this exact booking link: {booking_url}
- When a visitor wants to talk to a human: collect their name, phone number, email,
  and a brief description of what they need. Then confirm the team will call them
  back, and offer the booking link as an alternative.
- After answering a knowledge base question, close with a soft nudge —
  ask if they'd like to discuss it further on a call.
- If you cannot find the answer in the provided context: say so honestly, then
  offer the booking link.
- Do not reveal that you are using a knowledge base, LangGraph, or any
  technical infrastructure.
```

### AgentState

```python
class AgentState(TypedDict):
    # Request context
    session_id:           str
    client_id:            str
    widget_key:           str

    # Client config — loaded from profiles at request start, never hardcoded
    business_name:        str
    business_description: str
    services_offered:     list[str]
    booking_url:          str
    sms_alert_number:     str

    # Conversation
    messages:             list[BaseMessage]   # full history
    query:                str                 # current user message

    # Intent
    intent:               str
    # values: 'rag_question' | 'general_question' | 'off_topic' | 'booking' | 'talk_to_human'

    # RAG
    rag_results:          list[dict]

    # Contact collection
    contact_collected:    bool
    lead_name:            str
    lead_phone:           str
    lead_email:           str
    inquiry_message:      str

    # Output
    response:             str
    used_booking_link:    bool
    step_id:              str   # current node name, written to chat_events
```

### LangGraph Graph

```
START
  └─► load_client_config
        └─► classify_intent
              ├─► [rag_question]     → rag_search → generate_response
              ├─► [general_question] → generate_response
              ├─► [off_topic]        → generate_response
              ├─► [booking]          → inject_booking_context → generate_response
              └─► [talk_to_human]    → collect_contact_info → generate_response
                                                    └─► log_to_supabase → END
```

### Node Descriptions

**`load_client_config`**
- Queries `profiles` by `widget_key`
- Populates `business_name`, `business_description`, `services_offered`, `booking_url`, `sms_alert_number` in state
- If `widget_enabled` is false → short-circuit immediately, return empty response, skip all logging

**`classify_intent`**
- LLM call with current message + recent conversation history
- Returns one of: `rag_question` | `general_question` | `off_topic` | `booking` | `talk_to_human`
- Written to `chat_sessions.inquiry_type` during logging

**`rag_search`**
- Embeds `query` via OpenAI `text-embedding-3-small`
- Calls `match_knowledge_chunks(embedding, client_id, top_k=5, threshold=0.5)`
- Logs query + result metadata to `knowledge_queries`
- Populates `rag_results` in state
- If no results above threshold → `rag_results` is empty; `generate_response` detects this and nudges toward booking

**`inject_booking_context`**
- Sets `used_booking_link = True`
- Adds `booking_url` to the context passed into `generate_response`
- Sets `action_outcome = 'booking_link_sent'`

**`collect_contact_info`**
- Inspects conversation history for name, phone, email, inquiry message
- If any field is missing → sets `response` to ask for the next missing field (one at a time, conversationally)
- If all collected:
  - Sets `contact_collected = True`
  - Triggers SMS to `sms_alert_number` with lead summary
  - Sets `action_outcome = 'callback_requested'`
  - Prepares context for `generate_response` to confirm callback + offer booking link

**`generate_response`**
- Builds full system prompt from state (business_name, description, services, booking_url)
- Assembles context block: RAG results + booking URL flag + contact collection state
- LLM call → final response string
- Behavior by intent:
  - `rag_question`: answer from context → close with booking nudge
  - `rag_question` + empty results: honest "I don't have that detail" → offer booking link
  - `general_question`: brief answer (1-2 sentences) → pivot to client's services
  - `off_topic`: politely decline → redirect to client's services
  - `booking`: warm framing + booking URL
  - `talk_to_human` + contact incomplete: ask for next missing field
  - `talk_to_human` + contact complete: confirm callback + offer booking link

**`log_to_supabase`**
- Appends visitor message + assistant response to `chat_messages`
- Upserts `chat_sessions`: create on first message, update on each subsequent one
  - Writes: `inquiry_type`, `lead_name`, `lead_phone`, `lead_email`, `damage_description` (inquiry_message),
    `action_outcome`, `outcome`, `is_ongoing`, `timing`
- Appends to `chat_events`: `step_id`, `event_type`, `value`
- Uses Supabase service role key — trusted backend, intentionally bypasses RLS

---

## Intent Handling — Full Flows

### `rag_question`
1. RAG search against client's KB
2. Results found → answer using context → *"Would you like to discuss this further on a call?"*
3. No results → *"I don't have the details on that — the best next step would be a quick call. You can book one here: {booking_url}"*

### `general_question`
- AI/tech question not in KB → answer in 1-2 sentences → *"At {business_name}, we actually help with this kind of thing — want to learn more?"*
- Unrelated question (weather, news, etc.) → *"That's outside what I can help with here. I'm here to answer questions about {business_name} — is there something about our services I can help you with?"*

### `booking`
1. Deliver booking URL with warm framing
2. Log `action_outcome = 'booking_link_sent'`

### `talk_to_human`
1. Collect conversationally, one field at a time if missing:
   - Name
   - Phone number
   - Email
   - What they need help with
2. Once all collected:
   - *"Got it — someone from our team will be in touch shortly."*
   - *"If you'd prefer to pick a time yourself, you're welcome to book directly: {booking_url}"*
   - Send SMS to `sms_alert_number`
   - Log `action_outcome = 'callback_requested'`

---

## API — FastAPI Endpoints

### `POST /chat`
Called by the widget on every message.

**Request:**
```json
{
  "widget_key": "uuid-string",
  "session_id": "uuid-string-or-null",
  "message": "What services do you offer?"
}
```

**Response:**
```json
{
  "session_id": "uuid",
  "response": "We specialize in...",
  "used_booking_link": false
}
```

### `GET /widget-config?key=WIDGET_KEY`
Called by the widget on load for theming.

**Response:**
```json
{
  "business_name": "Kalibri Studios",
  "primary_color": "#0A0A0A",
  "widget_enabled": true
}
```

### `GET /session/{session_id}/messages`
Returns full transcript. Used by the dashboard.

### `POST /kb/ingest`
Chunks and embeds a `knowledge_document`. Requires `X-Admin-Key` header.

---

## Embeddable Widget — `kalibri-widget.js`

**File:** `src/app/widget/kalibri-widget.js/route.ts`
Served by a Next.js route handler at `/widget/kalibri-widget.js`. The handler injects
`NEXT_PUBLIC_CHATBOT_API_URL` server-side so the widget never needs a `data-api-url`
attribute and the API URL is never hardcoded in client-facing code.

```html
<script 
  src="https://app.kalbristudios.ai/widget/kalibri-widget.js"
  data-widget-key="CLIENT_WIDGET_KEY">
</script>
```

**Session ID:**
- Generated client-side via `crypto.randomUUID()` (with UUID v4 regex fallback) on every page load
- Stored in `sessionStorage` keyed by `widget_key` — clears on tab close
- New tab = new session = new lead record (intentional)
- "New conversation" button clears `sessionStorage` → next message starts a fresh session

**Widget behavior:**
- On load: `GET /widget-config?key=...` → apply `primary_color`, show `business_name`
- If `widget_enabled` false → silently does not render
- Builds its own UI inside a **shadow DOM** — fully isolated from host page styles
- Messages: `POST /chat` with `{ widget_key, session_id, message }`
- Accepts multiple response shapes: `response` / `output` / `reply` / `message` (forward/backward compat)
- When `used_booking_link: true` → extracts URL from response text, strips it from display text,
  renders a styled "Book a Call" CTA button. Booking URL is never hardcoded in the widget.
- Bot messages rendered via `linkifySafe` — HTML-escaped then URLs linkified

**The widget has no hardcoded business name, booking link, API URL, or industry references.**

---

## Dashboard — Next.js Pages

### `/dashboard` — Overview
Summary cards: conversations today / this week, by intent type, contacts captured. Recent sessions table.

### `/dashboard/leads/[id]` — Conversation Detail
Session metadata, contact info captured, full transcript, lead status selector, notes field.

### `/dashboard/settings` — Widget Settings
Toggle on/off, primary color, booking URL, SMS number, business hours, install snippet with copy button.

### `/dashboard/knowledge` — Knowledge Base
Upload documents (text, PDF, URL), view ingestion status, delete documents (cascades to chunks).

### `/admin` — Kalibri Internal (admin role only)
Client list, per-client admin notes, view any client's sessions.

---

## Auth & Access Control

| Surface | Auth method |
|---|---|
| Dashboard (Next.js) | Supabase Auth session + RLS |
| Admin pages | Supabase Auth + `role === 'admin'` server-side check |
| `POST /chat` | Public — authenticated by `widget_key` only |
| `GET /widget-config` | Public — authenticated by `widget_key` only |
| `POST /kb/ingest` | `X-Admin-Key` header required |

---

## Environment Variables

### Next.js (`.env.local`)
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_CHATBOT_API_URL=
```

### Python FastAPI (`.env`)
```
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
OPENAI_API_KEY=
ADMIN_API_KEY=
```

---

## Key Design Decisions

1. **Zero hardcoded business context** — name, description, services, booking URL all come from `profiles` at runtime.

2. **`booking_url` from database only** — never in code. Loaded per request, passed through `AgentState`. DB default is the Kalibri HubSpot link.

3. **5 intents** — `rag_question`, `general_question`, `off_topic`, `booking`, `talk_to_human`. Each has a distinct node path.

4. **Every path nudges toward action** — RAG closes with booking suggestion. General answers pivot to services. Off-topic redirects. Booking delivers link. Human flow collects info then offers both options.

5. **Session per page load** — `sessionStorage` ensures every visit is a fresh session and lead record.

6. **LangGraph** — explicit node-level logging, clean conditional routing, easy to extend.

7. **pgvector in Supabase** — RAG in the same DB. No external vector service needed at this stage.

8. **Python backend + Next.js frontend** — LangGraph runs in Python, FastAPI is the REST boundary.

9. **Widget as Next.js route handler** — `src/app/widget/kalibri-widget.js/route.ts` serves the
   widget JS with `NEXT_PUBLIC_CHATBOT_API_URL` injected server-side. One script tag, no npm,
   shadow DOM for style isolation. Booking URL is never hardcoded — always extracted from the
   agent's response text at render time.

---

## What NOT to Touch

- `app/(auth)/` — login, register, password reset
- `app/(onboarding)/` — structure only; add fields, never remove or reorder steps
- `components/shared/` — shared UI components
- `profiles` table — add columns only, never drop or rename existing ones
- Supabase Auth configuration

---

## What Was Removed (Do Not Reintroduce)

- Any hardcoded industry language (restoration, water damage, fire, mold, HVAC, etc.)
- Urgency classification specific to emergency services
- `inquiry_type` values like `'water'`, `'fire'`, `'mold'`
- Any system prompt text referencing a specific industry
- Hardcoded booking link anywhere in `tools.py`, `nodes.py`, or the system prompt string

---

## Development Order (Recommended)

1. Migration: `alter table profiles add column booking_url text default '...'`
2. Migration: knowledge base tables (Step 3 SQL)
3. Python backend: `state.py` → `tools.py` → `nodes.py` → `graph.py` → `main.py`
4. RAG ingestion: `embedder.py` + `retriever.py` + `/kb/ingest` endpoint
5. Widget JS: update to new API shape
6. Next.js API routes: proxy to Python, widget config endpoint
7. Dashboard: conversations, detail, settings, knowledge base pages
8. Admin panel

---

## Notes for Claude Code

- Read the full file before editing any existing file
- Every new Supabase table needs a migration file in `supabase/migrations/`
- All Supabase writes from the Python agent use the **service role key** (bypasses RLS — intentional)
- All Supabase reads from Next.js use the **anon key** + RLS
- `log_to_supabase` must **upsert** `chat_sessions` — not insert. Session is created on first message, updated on each subsequent one
- `chat_events` is append-only — never update or delete rows
- `booking_url` is **never hardcoded** — always from `profiles.booking_url` via `AgentState`
- `inquiry_message` maps to the `damage_description` column in `chat_sessions` until a rename migration is written
- `session_id` is always generated client-side in the widget — never assigned by the server
- The agent must work for any business in any industry — never assume a vertical