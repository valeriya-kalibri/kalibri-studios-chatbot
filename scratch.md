## Current Direction
App is fully built and deployed. Focus is on polish, testing, and client onboarding.

## Key Files
- `chatbot/agent/nodes.py` — LangGraph node logic, most-edited Python file
- `chatbot/agent/graph.py` — LangGraph graph definition
- `chatbot/main.py` — FastAPI entrypoint, /health, /chat, /widget-config
- `chatbot/Procfile` — Railway deployment command
- `src/app/widget/kalibri-widget.js/route.ts` — embeddable widget JS served via Next.js route handler
- `src/app/page.tsx` + `src/app/layout.tsx` — landing page
- `src/app/dashboard/(app)/settings/page.tsx` — widget settings, logo upload
- `src/app/admin/monitoring/page.tsx` — admin monitoring page (largest file)
- `src/app/api/auth/register/route.ts` — registration + Resend email
- `src/app/api/auth/send-reset-email/route.ts` — password reset email via Resend
- `supabase/migrations/` — 9 migration files, all applied

## Decisions Made
- 2026-05-06: Full app committed as working build (`0cba903`)
- 2026-05-06: Resend initialized inside handler (not at module level) to avoid build-time env var errors (`37123bb`)
- 2026-05-06: Forgot password flow fixed; booking nudge in widget fixed (`161542d`)
- 2026-05-06: Railway deployment: added explicit Procfile + /health endpoint (`71f098a`)
- 2026-05-06: HTTPS fix applied (`94b2d94`)
- 2026-05-06: Widget problem fixed (`0344e41`)
- 2026-05-06: LLM prompt tuned to be less pushy about booking (`2c31438`)
- 2026-05-06: Landing page wording updated (`15e7af3`)
- 2026-06-08: All 25 "modified" files in working tree are line-ending-only changes (CRLF→LF) — no real code changes

## What's Built
**Next.js Frontend (Vercel)**
- Landing page (`/`)
- Auth: login, register, forgot/reset password (Resend for emails)
- Onboarding flow (`/dashboard/onboarding/`)
- Dashboard: overview, chat/sessions, leads, analytics, settings (incl. logo upload), widget install, knowledge base
- Admin: client list, client detail, users, monitoring, system notes (list/new/detail/archived)
- Widget route handler: `/widget/kalibri-widget.js` — serves embeddable JS with API URL injected server-side

**Python Backend (Railway)**
- FastAPI + LangGraph agent
- Endpoints: `/health`, `/chat`, `/widget-config`, `/session/{id}/messages`, `/kb/ingest`
- Agent nodes: load_client_config, classify_intent, rag_search, inject_booking_context, collect_contact_info, generate_response, log_to_supabase
- RAG: OpenAI text-embedding-3-small + Supabase pgvector

**Database (Supabase)**
- 9 migrations applied
- Tables: profiles, chat_sessions, chat_events, chat_messages, admin_notes, knowledge_bases, knowledge_documents, knowledge_chunks, knowledge_queries

**What's NOT built / TODO**
- Twilio SMS alerts (sms_alert_number column exists, SMS send not wired up)
- tools.py (agent tools) not confirmed complete
- End-to-end testing with real client widget key
