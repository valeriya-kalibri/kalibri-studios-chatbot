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
├── src/
│   ├── app/
│   │   ├── auth/                        # Login, register, forgot/reset password — DO NOT MODIFY
│   │   ├── dashboard/
│   │   │   ├── onboarding/              # Onboarding flow — DO NOT MODIFY structure
│   │   │   ├── reactivate/              # Account reactivation
│   │   │   └── (app)/                  # Authenticated dashboard (shared layout)
│   │   │       ├── page.tsx            # Overview / home
│   │   │       ├── chat/               # Session list + detail (/chat/[sessionId])
│   │   │       ├── leads/              # Leads list
│   │   │       ├── analytics/          # Analytics page
│   │   │       ├── settings/           # Widget settings + logo upload
│   │   │       ├── widget-install/     # Install snippet page
│   │   │       └── knowledge/          # KB document upload and management
│   │   ├── widget/
│   │   │   └── kalibri-widget.js/
│   │   │       └── route.ts            # Serves embeddable widget JS (API URL injected server-side)
│   │   ├── admin/                      # Kalibri internal (admin role only)
│   │   │   ├── clients/                # Client list + client detail + CSV/PDF export
│   │   │   ├── users/                  # User list + user detail
│   │   │   ├── monitoring/             # Cross-client session monitoring
│   │   │   └── system-notes/           # Internal notes (list/new/detail/archived)
│   │   └── api/
│   │       ├── auth/                   # register, send-reset-email routes
│   │       ├── admin/clients/[id]/     # PDF export API
│   │       └── profile/onboarding/     # Onboarding profile upsert
│   ├── components/
│   │   ├── ui/                         # shadcn/ui components
│   │   ├── auth/                       # Auth forms (register, logout)
│   │   ├── admin/                      # Admin-specific components
│   │   ├── chat-widget/                # Embedded widget preview components
│   │   └── layout/                     # Shared layout components
│   └── lib/
│       ├── supabase/                   # browser.ts, client.ts, server.ts, admin.ts
│       └── chat/                       # Chat utility helpers
│
├── public/                             # Static assets + widget-test.html
│
├── chatbot/                            # Python LangGraph backend
│   ├── main.py                         # FastAPI entrypoint
│   ├── Procfile                        # Railway: web: uvicorn main:app --host 0.0.0.0 --port $PORT
│   ├── agent/
│   │   ├── graph.py                    # LangGraph StateGraph definition
│   │   ├── nodes.py                    # All node functions
│   │   └── state.py                    # AgentState TypedDict
│   ├── rag/
│   │   ├── retriever.py                # Supabase pgvector retriever
│   │   └── embedder.py                 # OpenAI embedding wrapper
│   ├── db/
│   │   └── supabase_client.py          # Supabase Python client (service role)
│   └── requirements.txt
│
└── supabase/
    └── migrations/                     # 9 SQL migration files, all applied
```

---

## Database Schema

### Core tables (Step 1 migration)

**`profiles`** — one row per client, linked to `auth.users` via `id = auth.uid()`

Columns relevant to the chatbot agent (loaded at request time via `widget_key`):

```
widget_key                text    — unique token embedded in the client's script tag
widget_enabled            bool    — if false, widget silently does not render
business_name             text    — injected into agent system prompt
business_description      text    — injected into agent system prompt
services_offered          text[]  — injected into agent system prompt
booking_url               text    — the scheduling link used by the agent at runtime
                                    DEFAULT: 'https://meetings-na2.hubspot.com/kalibri/discovery-call'
sms_alert_number          text    — legacy column (kept; not actively used for alerts)
notification_preference   text    — 'email' | 'sms' | 'both' DEFAULT 'email'
notification_email        text    — explicit alert recipient; falls back to account email
primary_color             text    — hex color used to theme the widget
logo_url                  text    — client logo shown in widget header
business_hours            jsonb   — { mon: { open: "08:00", close: "18:00" }, ... }
website_url               text
website_platform          text
widget_install_preference text
service_area              text
```

**`booking_url` is never hardcoded anywhere in the codebase.** Always loaded from `profiles.booking_url` via `widget_key` at the start of each request, passed into `AgentState`, and injected into the system prompt at runtime.

**`chat_sessions`** — one row per visitor conversation

Key columns written by the agent:
```
client_id, visitor_id, session_id
inquiry_type        — 'about_company' | 'service_inquiry' | 'booking' | 'talk_to_human' | 'general_question' | 'off_topic'
service_topic       — matched service name from services_offered, or ""
lead_name           — collected during booking/talk_to_human flow
lead_phone          — collected during booking/talk_to_human flow
lead_email          — collected during booking/talk_to_human flow
inquiry_message     — visitor's inquiry description
callback_preference — 'callback' | 'booking' | ''
lead_status         — 'new' | 'contacted' | 'closed' | 'lost'
action_outcome      — 'booking_link_sent' | 'callback_requested'
follow_up_status
outcome             — 'contact_captured' | 'partial_contact' | 'booking_link_sent' | 'abandoned'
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

### Applied migrations (all complete)

| File | What it adds |
|---|---|
| `20260501_add_profile_fields.sql` | `services_offered`, `service_area`, `sms_alert_number`, `business_hours`, `website_url`, `website_platform`, `widget_install_preference` on `profiles` |
| `20260502_add_booking_url.sql` | `booking_url` on `profiles` (default: Kalibri HubSpot link) |
| `20260503_profile_on_signup_trigger.sql` | Auto-creates `profiles` row on `auth.users` insert |
| `20260504_add_service_topic.sql` | `service_topic` on `chat_sessions` |
| `20260505_knowledge_base_tables.sql` | `knowledge_bases`, `knowledge_documents`, `knowledge_chunks`, `knowledge_queries` |
| `20260506_fix_missing_columns.sql` | `metadata` on `knowledge_chunks`; `query`, `result_count`, `session_id` on `knowledge_queries` |
| `20260507_add_logo_url.sql` | `logo_url` on `profiles` |
| `20260508_admin_rls_policies.sql` | Admin-role RLS policies on monitoring tables |
| `20260509_add_notification_columns.sql` | `notification_preference`, `notification_email` on `profiles` |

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

Your primary goal is to answer questions about {business_name} and its services
accurately and helpfully.

Rules:
- Only answer questions related to {business_name} and its services.
- For unrelated questions (weather, news, sports, etc.): politely decline and
  redirect to what {business_name} does. Do NOT suggest booking a call.
- For general AI or knowledge questions not covered by {business_name}: answer
  briefly in 1-2 sentences, then pivot back to {business_name}'s services.
  Do NOT suggest booking a call.
- When a visitor asks about pricing, wants to book, or asks to speak with someone:
  provide this exact booking link: {booking_url}
- When a visitor asks to book: first collect their name, phone number, and email
  one field at a time. Once all three are collected, provide the booking link.
- When a visitor wants to talk to a human: first collect their name, phone number,
  and email one field at a time. Once all three are collected, ask whether they
  prefer a callback from the team or to book a time directly.
- If you cannot find the answer in the provided context: say so honestly, ask if
  you can help with something else or if they'd like to schedule a consultation.
- Do not suggest booking in every response. Carry a natural conversation and do
  not be booking-pushy. Offer booking after 3+ messages, or if the visitor asks
  about booking/pricing/speaking with a human.
- Do not reveal that you are using a knowledge base, LangGraph, or any
  technical infrastructure.
```

### AgentState

```python
class AgentState(TypedDict):
    # Request context
    session_id:              str
    client_id:               str
    widget_key:              str
    widget_enabled:          bool

    # Client config — loaded from profiles at request start, never hardcoded
    business_name:           str
    business_description:    str
    services_offered:        list[str]
    booking_url:             str
    sms_alert_number:        str

    # Client notification config — loaded from profiles
    notification_preference: str   # 'email' | 'sms' | 'both'
    notification_email:      str   # explicit alert address; falls back to account_email
    account_email:           str   # auth account email, fallback for alerts

    # Conversation
    messages:                list[BaseMessage]   # history (excluding current message)
    query:                   str                 # current user message

    # Intent
    intent:                  str
    # values: 'about_company' | 'service_inquiry' | 'general_question' | 'off_topic'
    #         'booking' | 'talk_to_human' | 'booking_clicked'

    # RAG
    rag_results:             list[dict]
    service_topic:           str   # matched service name from services_offered, or ""

    # Contact collection
    contact_collected:       bool
    lead_name:               str
    lead_phone:              str
    lead_email:              str
    inquiry_message:         str
    callback_preference:     str   # 'callback' | 'booking' | ''

    # Output
    response:                str
    used_booking_link:       bool
    action_outcome:          str   # 'booking_link_sent' | 'callback_requested'
    timing:                  str   # 'business_hours' | 'after_hours'
    step_id:                 str   # current node name, written to chat_events
```

### LangGraph Graph

```
START
  └─► load_client_config
        ├─► [widget_enabled=false] → END
        └─► classify_intent
              ├─► [about_company]    → rag_search → generate_response
              ├─► [service_inquiry]  → rag_search → generate_response
              ├─► [general_question] → generate_response
              ├─► [off_topic]        → generate_response
              ├─► [booking]          → collect_contact_info → generate_response
              └─► [talk_to_human]    → collect_contact_info → generate_response
                                                   └─► log_to_supabase → END
```

### Node Descriptions

**`load_client_config`**
- Queries `profiles` by `widget_key`
- Populates `business_name`, `business_description`, `services_offered`, `booking_url`, `sms_alert_number` in state
- If `widget_enabled` is false → short-circuit immediately, return empty response, skip all logging

**`classify_intent`**
- LLM call with current message + recent conversation history (last 6 messages)
- Returns one of: `about_company` | `service_inquiry` | `general_question` | `off_topic` | `booking` | `talk_to_human`
- Special: if query is the literal string `__booking_link_clicked__`, returns `booking_clicked` without an LLM call
- Written to `chat_sessions.inquiry_type` during logging
- `about_company` = questions about the company as an entity (team, hours, location). NOT about specific services.
- `service_inquiry` = any question that names or asks about a specific service/product, even phrased as "what is X?" or "tell me about X"

**`rag_search`**
- Extracts `service_topic` from query (matched against `services_offered`) for both `about_company` and `service_inquiry` intents
- Preserves `service_topic` from prior turns — never clears it once set
- `_extract_service_topic` only matches if the query explicitly names a service — no fuzzy/adjacent matching
- Embeds `query` via OpenAI `text-embedding-3-small`
- Calls `match_knowledge_chunks(embedding, client_id, top_k=5, threshold=0.5)`
- Logs query + result count to `knowledge_queries`
- Populates `rag_results` in state
- If no results above threshold → `rag_results` is empty; `generate_response` detects this and offers booking

**`collect_contact_info`**
- Handles both `booking` and `talk_to_human` intents
- Inspects conversation history for name, phone, email
- If any field is missing → returns early with a prompt asking for the next missing field
- If all collected:
  - Sets `contact_collected = True`
  - Sends email alert to `notification_email` (or account email as fallback) via SMTP
  - Asks visitor whether they prefer a callback or to book directly (sets `callback_preference`)

**`generate_response`**
- Builds full system prompt from state (business_name, description, services, booking_url)
- LLM call (default: gpt-4o, configurable via `CHAT_MODEL` env var) → final response string
- Behavior by intent:
  - `about_company` / `service_inquiry`: answer from RAG context → natural conversation (booking nudge only after 3+ turns)
  - `about_company` / `service_inquiry` + empty RAG: "I don't have that detail" → offer to schedule a consultation
  - `general_question`: brief answer (1-2 sentences) → pivot to client's services
  - `off_topic`: politely decline → redirect to client's services (no booking push)
  - `booking` + contact incomplete: ask for next missing field
  - `booking` + contact complete: provide booking link
  - `talk_to_human` + contact incomplete: ask for next missing field
  - `talk_to_human` + contact complete + `callback_preference='callback'`: confirm callback
  - `talk_to_human` + contact complete + `callback_preference='booking'`: provide booking link
  - `booking_clicked`: log the event, no response text

**`log_to_supabase`**
- Appends visitor message + assistant response to `chat_messages`
- Upserts `chat_sessions`: create on first message, update on each subsequent one
  - Writes: `inquiry_type`, `lead_name`, `lead_phone`, `lead_email`, `inquiry_message`,
    `callback_preference`, `action_outcome`, `outcome`, `is_ongoing`, `timing`
- Outcome is **monotonically increasing** — reads prior outcome from DB before every upsert and never overwrites with a worse value. Priority: `contact_captured (4) > partial_contact (3) > booking_link_sent/booking_confirmed (2) > abandoned (1)`.
- `inquiry_type` tracks the **topic** (what they asked about), not the action. `booking` and `talk_to_human` intents do NOT overwrite an existing content intent (`about_company`, `service_inquiry`, `general_question`, `off_topic`). If a visitor asks about a service then requests a human, `inquiry_type` stays as the content intent; the action is tracked in `action_outcome`.
- Appends to `chat_events`: `step_id`, `event_type`, `value`
- Uses Supabase service role key — trusted backend, intentionally bypasses RLS

---

## Intent Handling — Full Flows

### `about_company` / `service_inquiry`
1. RAG search against client's KB
2. Results found → answer using context. Booking nudge only after 3+ turns.
3. No results → "I don't have the details on that — ask if they'd like to schedule a consultation."

### `general_question`
- Answer briefly (1-2 sentences) → pivot to client's services. No booking push.

### `off_topic`
- Politely decline → redirect to client's services. No booking push.

### `booking`
1. Collect name, phone, email one field at a time
2. Once all collected → provide booking link
3. Log `action_outcome = 'booking_link_sent'`
4. Send email alert to `notification_email`

### `talk_to_human`
1. Collect name, phone, email one field at a time
2. Once all collected → ask: callback from team, or book directly?
3. Send email alert to `notification_email`
4. If callback: *"Got it — someone from our team will be in touch shortly."* → `action_outcome = 'callback_requested'`
5. If booking: provide booking link → `action_outcome = 'booking_link_sent'`

### `booking_clicked`
- Widget fires `__booking_link_clicked__` signal when visitor clicks "Book a Call" CTA
- Agent logs the event to `chat_events`, no response text returned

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
  "widget_enabled": true,
  "logo_url": "https://..."
}
```

### `GET /session/{session_id}/messages`
Returns full transcript. Used by the dashboard.

### `GET /health`
Railway health check. Returns `{"status": "ok"}`.

### `POST /kb/ingest`
Chunks and embeds a `knowledge_document`. Authenticated by `widget_key` in the request body (resolves client_id from profiles).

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

### `/dashboard/chat` — Session List
Filterable list of all chat sessions for the client.

### `/dashboard/chat/[sessionId]` — Session Detail
Session metadata, contact info captured, full transcript, outcome buttons, lead status selector.

### `/dashboard/leads` — Leads List
Filtered view of sessions where contact info was captured.

### `/dashboard/analytics` — Analytics
Charts and metrics: intent breakdown (topic intents only), outcome breakdown cards, service topic breakdown, volume over time.
- Intent filter shows: All | About Us | Service Inquiry | General | Off Topic — topic intents only. Booking and Talk to Human are NOT in this filter; those are tracked in the outcome cards.
- "Service Inquiry" filter uses `inquiry_type = 'service_inquiry' OR service_topic IS NOT NULL` — catches sessions where the topic intent was overwritten by a later action.
- Chat log page "Talk to Human" filter uses `inquiry_type = 'talk_to_human' OR action_outcome = 'callback_requested'`.

### `/dashboard/settings` — Widget Settings
Toggle widget on/off, primary color, logo upload, booking URL, notification email, business hours.

### `/dashboard/widget-install` — Install Instructions
Embed snippet with copy button, install instructions by platform.

### `/dashboard/knowledge` — Knowledge Base
Upload documents (text, PDF, URL), view ingestion status, delete documents (cascades to chunks).

## Admin — Kalibri Internal (admin role only)

### `/admin/clients` — Client List
All client accounts. Export to CSV or PDF per client.

### `/admin/clients/[id]` — Client Detail
Client profile, widget key, sessions, export options.

### `/admin/users` — User List
All registered users.

### `/admin/monitoring` — Cross-Client Monitoring
Filterable session monitoring across all clients.

### `/admin/system-notes` — Internal Notes
Create, view, archive internal Kalibri notes. Not visible to clients.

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
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=      # Note: NOT ANON_KEY — Supabase SSR uses publishable key
NEXT_PUBLIC_CHATBOT_API_URL=               # Python backend URL (Railway or localhost:8000)
NEXT_PUBLIC_APP_URL=                       # App domain for widget embed snippet (e.g. https://k-ai.kalibristudios.ai)
SUPABASE_SERVICE_ROLE_KEY=                 # Server-side only (admin client)
RESEND_API_KEY=                            # Email sending (register + password reset)
EMAIL_FROM=                                # From address for Resend emails
```

### Python FastAPI (`chatbot/.env`)
```
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
OPENAI_API_KEY=
CHAT_MODEL=gpt-4o                          # Optional — defaults to gpt-4o
SMTP_HOST=                                 # Optional — for lead email alerts
SMTP_PORT=587                              # Optional
SMTP_USER=                                 # Optional
SMTP_PASSWORD=                             # Optional
SMTP_FROM=                                 # Optional
```

---

## Key Design Decisions

1. **Zero hardcoded business context** — name, description, services, booking URL all come from `profiles` at runtime.

2. **`booking_url` from database only** — never in code. Loaded per request, passed through `AgentState`. DB default is the Kalibri HubSpot link.

3. **Intent = topic, action_outcome = action** — `inquiry_type` stores what the visitor asked about (`about_company`, `service_inquiry`, `general_question`, `off_topic`). `booking` and `talk_to_human` are actions tracked in `action_outcome` and `outcome` — they do not overwrite a content intent in `inquiry_type`.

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

## Build Status

**Retired as of 2026-12-12.** All planned features were built and the platform ran in
production; the hosted environments (Vercel, Railway, Supabase) have since been torn down.
This repository is kept as a read-only reference. The code still runs locally against a
fresh Supabase project — see `README.md`.

Previously deployed:
- Next.js app → Vercel
- Python backend → Railway
- Database → Supabase (10 migrations applied)

**Known gaps at retirement:**
- SMS alerts: `sms_alert_number` column exists on profiles, but outbound SMS (Twilio) is not wired up. Email alerts (Resend) are the active notification path.

---

## Notes for Claude Code

- Read the full file before editing any existing file
- Every new Supabase table needs a migration file in `supabase/migrations/`
- All Supabase writes from the Python agent use the **service role key** (bypasses RLS — intentional)
- All Supabase reads from Next.js use the **publishable key** + RLS (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, not `ANON_KEY`)
- `log_to_supabase` must **upsert** `chat_sessions` — not insert. Session is created on first message, updated on each subsequent one
- `chat_events` is append-only — never update or delete rows
- `booking_url` is **never hardcoded** — always from `profiles.booking_url` via `AgentState`
- `session_id` is always generated client-side in the widget — never assigned by the server
- The agent must work for any business in any industry — never assume a vertical
- Intents are: `about_company`, `service_inquiry`, `general_question`, `off_topic`, `booking`, `talk_to_human`, `booking_clicked` — do not use the old `rag_question` value
- There is no `tools.py` in `chatbot/agent/` — all logic is in `nodes.py`
- Lead notifications are email-only (Resend via `_send_email_alert`). SMS is not wired up.
- `_send_email_alert` is called via `asyncio.to_thread` inside `log_to_supabase` — keeps it off the async event loop
- `RESEND_API_KEY` and `EMAIL_FROM` must be set in Railway env vars for email alerts to send
- Do NOT add a `chat_sessions` read to `main.py` — `collect_contact_info` re-extracts all contact fields from full conversation history on every turn; a duplicate DB read is unnecessary and causes 500s for new sessions (no row exists yet)
- `chat_sessions.outcome` valid values: `'contact_captured'` | `'partial_contact'` | `'booking_link_sent'` | `'abandoned'` — `partial_contact` means name was captured but phone/email were not
- Dashboard lead counts and Analytics "Contacts Captured" are both based on `lead_name IS NOT NULL` — any session with a name is a lead. Do not filter to `outcome = 'contact_captured'` only.
- Recent Activity "Lead captured" badge is based on `lead_name IS NOT NULL`, not on the `outcome` field — `outcome` can lag behind actual contact data due to intent reclassification on later turns.
- Analytics service topic breakdown counts `service_topic` across ALL intent types. Shown as "Service Inquiries" section separate from intent breakdown.
- Analytics outcome card labels: "Booking Opened" = booking link was clicked (`booking_confirmed`); "Link Sent, Not Clicked" = link was provided but not confirmed clicked (`booking_link_sent`).
- Analytics intent filter is topic-only: About Us, Service Inquiry, General, Off Topic. Do NOT add Booking or Talk to Human back to this filter — those are in the outcome cards.
- `inquiry_type` on `chat_sessions` is the topic intent and must never be overwritten by `booking` or `talk_to_human` if a content intent is already stored. Do not change this logic in `log_to_supabase`.
- `service_topic` is extracted for both `about_company` and `service_inquiry` turns. Do not restrict it to `service_inquiry` only.
- Next.js 16 uses `src/proxy.ts` as the middleware entry point, not `middleware.ts`. Do not create or restore `src/middleware.ts`.