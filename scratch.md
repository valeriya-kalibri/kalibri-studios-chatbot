## Current Direction
App is fully built and deployed. Focus is on testing and client onboarding. Dashboard accuracy bugs fixed 2026-06-29 (session 2).

## Key Files
- `chatbot/agent/nodes.py` — LangGraph node logic, most-edited Python file
- `chatbot/agent/graph.py` — LangGraph graph definition
- `chatbot/main.py` — FastAPI entrypoint, /health, /chat, /widget-config
- `chatbot/requirements.txt` — Python deps, includes resend>=2.0.0
- `chatbot/Procfile` — Railway deployment command
- `src/app/widget/kalibri-widget.js/route.ts` — embeddable widget JS served via Next.js route handler
- `src/app/page.tsx` + `src/app/layout.tsx` — landing page
- `src/app/dashboard/(app)/settings/page.tsx` — widget settings, logo upload
- `src/app/admin/monitoring/page.tsx` — admin monitoring page (largest file)
- `src/app/api/auth/register/route.ts` — registration + Resend email
- `src/app/api/auth/send-reset-email/route.ts` — password reset email via Resend
- `supabase/migrations/` — 10 migration files, all applied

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
- 2026-06-29: Email alerts switched from SMTP to Resend API — SMTP was never configured on Railway
- 2026-06-29: `_send_email_alert` wrapped in `asyncio.to_thread` in `log_to_supabase` — was blocking the async event loop and hanging the bot
- 2026-06-29: Stronger "ask for next field" instruction in `generate_response` — LLM was hallucinating callback confirmation before all 3 contact fields collected
- 2026-06-29: Added `partial_contact` outcome to `chat_sessions` — shows in dashboard when name captured but phone/email not yet given
- 2026-06-29: Migration `20260510_cleanup_chat_sessions.sql` applied — added `callback_preference` column (was missing), confirmed `inquiry_message` exists, removed `damage_description` references everywhere
- 2026-06-29: DO NOT add a `chat_sessions` read to `main.py` — caused 500s for all new visitors (no session row exists on first message). `collect_contact_info` re-extracts from conversation history, no DB read needed.
- 2026-06-29: `log_to_supabase` outcome protection added — outcome can only ever move forward (contact_captured > partial_contact > booking_link_sent > abandoned). Fixes bug where later turns with a different intent classification would overwrite a good outcome back to `abandoned`.
- 2026-06-29: Dashboard lead counts now include `partial_contact` alongside `contact_captured`. Follow-up query updated to match.
- 2026-06-29: Recent Activity "Lead captured" badge now based on `lead_name IS NOT NULL`, not on `outcome` field — outcome field was unreliable for display purposes.
- 2026-06-29: Analytics "Contacts Captured" and conversion rate now based on `lead_name IS NOT NULL` (same as dashboard). Follow-up query updated to match.
- 2026-06-29: Analytics service topic breakdown now counts topics from ALL intent types (not just service_inquiry) — matches chat logs behavior. Shown as a separate "Service Inquiries" section above intent breakdown.
- 2026-06-29: Analytics outcome card "Booking Link Sent" renamed to "Link Sent, Not Clicked" to distinguish from "Booking Opened" (clicked).
- 2026-06-29: Help page Analytics entry updated to document Service Inquiries section and all outcome cards.
- 2026-06-29: `_extract_service_topic` prompt tightened — only matches if query explicitly names a service; no fuzzy/adjacent matching. Fixes "AI Voice Agent" being tagged as "AI Chatbot".
- 2026-06-29: `classify_intent` prompt clarified — `service_inquiry` = any question naming a specific service; `about_company` = company-as-entity only (team, hours, location, not products).
- 2026-06-29: `rag_search` now extracts `service_topic` for both `about_company` AND `service_inquiry` turns. Also preserves existing `service_topic` from prior turns (never clears it mid-session).
- 2026-06-29: `log_to_supabase` now preserves content intent — `booking`/`talk_to_human` intents do not overwrite an existing `inquiry_type` content value. Topic and action are tracked separately: `inquiry_type` = topic, `action_outcome` = action.
- 2026-06-29: Analytics intent filter now shows topic intents only (About Us, Service Inquiry, General, Off Topic). Booking and Talk to Human removed — those are in the outcome breakdown cards.
- 2026-06-29: Analytics "Service Inquiry" filter uses OR: `inquiry_type = 'service_inquiry' OR service_topic IS NOT NULL`.
- 2026-06-29: Chat log "Talk to Human" filter uses OR: `inquiry_type = 'talk_to_human' OR action_outcome = 'callback_requested'`.
- 2026-06-29: Chat log "Booking" filter uses: `outcome IN ('booking_link_sent', 'booking_confirmed')`.
- 2026-06-29: Next.js 16 uses `src/proxy.ts` as middleware entry point. Do not create `src/middleware.ts` — it conflicts.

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
- Agent nodes: load_client_config, classify_intent, rag_search, collect_contact_info, generate_response, log_to_supabase
- RAG: OpenAI text-embedding-3-small + Supabase pgvector
- Email alerts via Resend (`RESEND_API_KEY` + `EMAIL_FROM` must be set in Railway env vars)

**Database (Supabase)**
- 10 migrations applied
- Tables: profiles, chat_sessions, chat_events, chat_messages, admin_notes, knowledge_bases, knowledge_documents, knowledge_chunks, knowledge_queries
- `chat_sessions` outcome values: `contact_captured` | `partial_contact` | `booking_link_sent` | `abandoned`

**What's NOT built / TODO**
- Twilio SMS alerts (sms_alert_number column exists, SMS send not wired up)
- End-to-end testing with real client widget key

**Recent Additions**
- 2026-06-29: Help tab added — `/dashboard/help` — accordion FAQ covering 13 topics
