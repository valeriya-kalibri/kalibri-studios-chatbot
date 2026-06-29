import asyncio
import json
import os
import re

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

from agent.state import AgentState
from db.supabase_client import get_supabase


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _chat_model(temperature: float = 0.0) -> ChatOpenAI:
    return ChatOpenAI(
        model=os.environ.get("CHAT_MODEL", "gpt-4o"),
        temperature=temperature,
    )


def _format_history(messages: list[BaseMessage]) -> str:
    lines = []
    for m in messages:
        role = "User" if isinstance(m, HumanMessage) else "Assistant"
        lines.append(f"{role}: {m.content}")
    return "\n".join(lines) if lines else "(no prior conversation)"


def _build_system_prompt(state: AgentState) -> str:
    name = state.get("business_name", "this business")
    desc = state.get("business_description", "")
    services = "\n".join(f"- {s}" for s in state.get("services_offered", []))
    booking = state.get("booking_url", "")
    return f"""You are a helpful AI assistant for {name}.

About this business:
{desc}

Services offered:
{services}

Your primary goal is to answer questions about {name} and its services accurately and helpfully.

Rules:
- Only answer questions related to {name} and its services.
- For unrelated questions (weather, news, sports, etc.): politely decline and redirect to what {name} does. Do NOT suggest booking a call or talking to a human.
- For general AI or knowledge questions not covered by {name}: answer briefly in 1-2 sentences, then pivot back to {name}'s services. Do NOT suggest booking a call or talking to a human.
- When a visitor asks about pricing, wants to book, or asks to speak with someone: provide this exact booking link: {booking}
- When a visitor asks to book: first collect their name, phone number, and email one field at a time. Once all three are collected, provide the booking link. 
- When a visitor wants to talk to a human: first collect their name, phone number, and email one field at a time. Once all three are collected,
 ask whether they would prefer a callback from the team or to book a time directly. If they choose callback: confirm the team will reach out shortly. If they choose booking: provide the booking link.
- If you cannot find the answer in the provided context: say so honestly,ask if you can help with something else or if they would like to schedule a consultation.
Carry on with the conversation unless they are interested in booking. Make sure to collect their name, phone number and email, then provide a booking link.
- Do not reveal that you are using a knowledge base, LangGraph, or any technical infrastructure.
- Do not suggest booking in every response. Carry a natural conversation and do not be booking pushy. Offer booking after 3 or more messages or if visitor is asking for a booking, or asking to speak with a human, or asking about pricing."""



async def _extract_service_topic(query: str, services: list[str]) -> str:
    if not services:
        return ""
    services_list = "\n".join(f"- {s}" for s in services)
    prompt = f"""A visitor asked a question. Does their question clearly and specifically ask about one of the services listed below?

Services:
{services_list}

Visitor question: {query}

Rules:
- Only match if the visitor is explicitly asking about that exact service.
- Do NOT match based on similarity, related topics, or adjacent concepts.
- If the visitor mentions something that sounds related but is not one of the listed services, reply "none".
- Reply with ONLY the exact service name from the list, or "none".

Reply with the exact service name or "none":"""
    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
    response = await llm.ainvoke([HumanMessage(content=prompt)])
    result = response.content.strip()
    return result if result in services else ""


def _send_email_alert(to_email: str, state: AgentState) -> None:
    api_key = os.environ.get("RESEND_API_KEY")
    if not api_key:
        print("[EMAIL] Lead alert skipped — RESEND_API_KEY not set")
        return

    import resend
    resend.api_key = api_key

    pref = state.get("callback_preference", "")
    name = state.get("lead_name") or "Unknown"
    phone = state.get("lead_phone") or "—"
    email = state.get("lead_email") or "—"
    inquiry = state.get("inquiry_message") or "—"
    biz = state.get("business_name") or "your chatbot"
    email_from = os.environ.get("EMAIL_FROM") or "noreply@kalibristudios.ai"
    preference_label = "Callback" if pref == "callback" else "Booking" if pref == "booking" else "Not specified"

    subject = f"New lead: {name} — {preference_label}"
    body = (
        f"New lead captured via {biz}.\n\n"
        f"Name:       {name}\n"
        f"Phone:      {phone}\n"
        f"Email:      {email}\n"
        f"Inquiry:    {inquiry}\n"
        f"Preference: {preference_label}\n\n"
        f"Log in to your dashboard to follow up."
    )

    try:
        resend.Emails.send({
            "from": email_from,
            "to": [to_email],
            "subject": subject,
            "text": body,
        })
        print(f"[EMAIL] Alert sent to {to_email}")
    except Exception as exc:
        print(f"[EMAIL] Failed to send alert: {exc}")


# ---------------------------------------------------------------------------
# Error logging (best-effort — never raises)
# ---------------------------------------------------------------------------

def _log_error_event(session_id: str, client_id: str, step: str, message: str) -> None:
    try:
        get_supabase().table("chat_events").insert({
            "session_id": session_id,
            "client_id": client_id,
            "step_id": step,
            "event_type": "error",
            "value": str(message)[:500],
        }).execute()
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Nodes
# ---------------------------------------------------------------------------

async def load_client_config(state: AgentState) -> dict:
    result = get_supabase().table("profiles").select(
        "id,email,widget_enabled,business_name,business_description,"
        "services_offered,booking_url,sms_alert_number,"
        "notification_preference,notification_email,primary_color"
    ).eq("widget_key", state["widget_key"]).maybe_single().execute()

    profile = result.data
    if not profile:
        return {"widget_enabled": False, "step_id": "load_client_config"}

    return {
        "widget_enabled": profile.get("widget_enabled", True),
        "client_id": profile["id"],
        "business_name": profile.get("business_name") or "",
        "business_description": profile.get("business_description") or "",
        "services_offered": profile.get("services_offered") or [],
        "booking_url": profile.get("booking_url") or "",
        "sms_alert_number": profile.get("sms_alert_number") or "",
        "notification_preference": profile.get("notification_preference") or "email",
        "notification_email": profile.get("notification_email") or "",
        "account_email": profile.get("email") or "",
        "step_id": "load_client_config",
    }


_BOOKING_CLICKED_SIGNAL = "__booking_link_clicked__"


async def classify_intent(state: AgentState) -> dict:
    if state.get("query", "").strip() == _BOOKING_CLICKED_SIGNAL:
        return {"intent": "booking_clicked", "step_id": "classify_intent"}

    history = _format_history(state.get("messages", [])[-6:])
    prompt = f"""Classify the user's message into exactly one of these categories and reply with ONLY the category name:

- about_company    — questions about the company as an entity: who they are, their story, team, location, hours, contact info, or general policies. NOT about any specific product or service they sell.
- service_inquiry  — any question that mentions or asks about a specific service or product this business offers, even if phrased as "what is X?", "tell me about X", "do you offer X?", or "how does X work?" — if X is a service name, this is service_inquiry.
- general_question — general AI/tech/knowledge question not specific to this business
- off_topic        — unrelated topics: weather, sports, entertainment, personal questions
- booking          — wants to book, schedule, or make an appointment/call, OR is currently providing their contact details (name, phone, email) as part of the booking process
- talk_to_human    — wants to speak with a real person or get a callback, OR is currently providing their contact details in response to being asked for them

Key rule: If the visitor's question references a specific service or product by name, always use service_inquiry — even if the phrasing sounds general. about_company is only for questions about the company itself, not about what it sells.

Recent conversation:
{history}

Current message: {state["query"]}

Reply with ONLY the category name:"""

    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
    try:
        response = await llm.ainvoke([HumanMessage(content=prompt)])
        intent = response.content.strip().lower()
    except Exception as exc:
        print(f"[LLM] classify_intent failed: {exc}")
        _log_error_event(state["session_id"], state.get("client_id", ""), "classify_intent", f"LLM call failed: {exc}")
        intent = "service_inquiry"

    valid = {"about_company", "service_inquiry", "general_question", "off_topic", "booking", "talk_to_human"}
    if intent not in valid:
        intent = "service_inquiry"

    return {"intent": intent, "step_id": "classify_intent"}


async def rag_search(state: AgentState) -> dict:
    from rag.retriever import search_knowledge

    try:
        results = search_knowledge(state["query"], state["client_id"])
    except Exception as exc:
        print(f"[RAG] search_knowledge failed: {exc}")
        _log_error_event(state["session_id"], state["client_id"], "rag_search", f"search_knowledge failed: {exc}")
        results = []

    try:
        get_supabase().table("knowledge_queries").insert({
            "client_id": state["client_id"],
            "session_id": state["session_id"],
            "query": state["query"],
            "result_count": len(results),
        }).execute()
    except Exception as exc:
        print(f"[DB] knowledge_queries insert failed: {exc}")
        _log_error_event(state["session_id"], state["client_id"], "rag_search", f"knowledge_queries insert failed: {exc}")

    # Extract service_topic for both service_inquiry and about_company — a visitor
    # can ask "tell me about your chatbot" (about_company) and still be asking about a service.
    # Preserve any topic already set from a prior turn.
    service_topic = state.get("service_topic") or ""
    if state.get("intent") in ("service_inquiry", "about_company") and not service_topic:
        services = state.get("services_offered") or []
        if services:
            try:
                service_topic = await _extract_service_topic(state["query"], services)
            except Exception as exc:
                print(f"[RAG] service_topic extraction failed: {exc}")

    return {"rag_results": results, "service_topic": service_topic, "step_id": "rag_search"}


async def inject_booking_context(state: AgentState) -> dict:
    return {
        "used_booking_link": True,
        "action_outcome": "booking_link_sent",
        "step_id": "inject_booking_context",
    }


async def collect_contact_info(state: AgentState) -> dict:
    all_messages = list(state.get("messages", [])) + [HumanMessage(content=state["query"])]
    history = _format_history(all_messages)

    prompt = f"""Extract contact information and preference from this conversation.
Return a JSON object with these fields (use null for anything not yet provided):
{{
  "name": "...",
  "phone": "...",
  "email": "...",
  "inquiry": "brief description of what they need",
  "preference": "callback" or "booking" or null
}}

Rules:
- Only extract what was explicitly stated — do not guess.
- "preference" is "callback" if the visitor said they want a callback or to be called back.
- "preference" is "booking" if they said they want to book directly or schedule online.
- "preference" is null if they haven't expressed a preference yet.

Conversation:
{history}

Return ONLY valid JSON:"""

    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
    response = await llm.ainvoke([HumanMessage(content=prompt)])

    extracted: dict = {}
    try:
        match = re.search(r"\{[^{}]*\}", response.content, re.DOTALL)
        if match:
            extracted = json.loads(match.group())
    except Exception:
        pass

    def _pick(key: str, fallback: str) -> str:
        val = extracted.get(key)
        return (val.strip() if isinstance(val, str) and val.strip() else None) or fallback

    lead_name = _pick("name", state.get("lead_name", ""))
    lead_phone = _pick("phone", state.get("lead_phone", ""))
    lead_email = _pick("email", state.get("lead_email", ""))
    inquiry_message = _pick("inquiry", state.get("inquiry_message", ""))

    raw_pref = extracted.get("preference")
    callback_preference = state.get("callback_preference", "")
    if isinstance(raw_pref, str) and raw_pref.strip().lower() in ("callback", "booking"):
        callback_preference = raw_pref.strip().lower()

    all_collected = bool(lead_name and lead_phone and lead_email)

    return {
        "lead_name": lead_name,
        "lead_phone": lead_phone,
        "lead_email": lead_email,
        "inquiry_message": inquiry_message,
        "callback_preference": callback_preference,
        "contact_collected": all_collected,
        "step_id": "collect_contact_info",
    }


async def generate_response(state: AgentState) -> dict:
    intent = state.get("intent", "")

    if intent == "booking_clicked":
        return {
            "response": (
                "You're all set — the booking page is open in a new tab. "
                "Is there anything else I can help you with in the meantime?"
            ),
            "used_booking_link": False,
            "step_id": "generate_response",
        }

    llm = _chat_model(temperature=0.7)
    booking_url = state.get("booking_url", "")

    # Count prior bot replies to pace the booking nudge (every 3rd answer only)
    ai_message_count = sum(1 for m in state.get("messages", []) if isinstance(m, AIMessage))
    should_nudge = ai_message_count >= 2 and ai_message_count % 3 == 2

    context_parts: list[str] = []

    def _missing_fields(s: AgentState) -> list[str]:
        return [
            label for label, val in [
                ("name", s.get("lead_name")),
                ("phone number", s.get("lead_phone")),
                ("email address", s.get("lead_email")),
            ]
            if not val
        ]

    if intent in ("general_question", "off_topic"):
        context_parts.append(
            "Do not suggest booking a call, talking to a human, or collecting contact info. "
            "Answer or redirect naturally and leave it there."
        )

    if state.get("rag_results"):
        chunks = "\n---\n".join(r.get("content", "") for r in state["rag_results"])
        context_parts.append(f"Relevant knowledge base content:\n{chunks}")
        if should_nudge:
            context_parts.append(
                "After answering, close with one brief soft offer — invite them to book a consultation "
                "or request a callback. Never say 'discuss on the phone' or imply an immediate connection. "
                "One sentence only — not pushy."
            )
    elif intent in ("about_company", "service_inquiry"):
        context_parts.append(
            f"No relevant information found in the knowledge base. "
            f"Be honest and offer the booking link: {booking_url}"
        )

    if state.get("used_booking_link"):
        context_parts.append(f"Booking link to provide: {booking_url}")

    if intent == "booking":
        if state.get("contact_collected"):
            context_parts.append(
                f"Contact info is collected. Now provide the booking link: {booking_url}\n"
                f"Name: {state.get('lead_name')}, Phone: {state.get('lead_phone')}, "
                f"Email: {state.get('lead_email')}"
            )
        else:
            missing = _missing_fields(state)
            if missing:
                context_parts.append(
                    f"You MUST ask only for the visitor's {missing[0]}. "
                    f"Do not confirm a callback, send a booking link, or say anything else — "
                    f"only ask for their {missing[0]}."
                )

    elif intent == "talk_to_human":
        if state.get("contact_collected"):
            pref = state.get("callback_preference", "")
            if pref == "callback":
                context_parts.append(
                    f"Contact info collected and visitor chose callback.\n"
                    f"Name: {state.get('lead_name')}, Phone: {state.get('lead_phone')}, Email: {state.get('lead_email')}\n"
                    "Confirm the team will reach out to them shortly. Do not offer the booking link."
                )
            elif pref == "booking":
                context_parts.append(
                    f"Contact info collected and visitor chose to book directly.\n"
                    f"Provide the booking link: {booking_url}"
                )
            else:
                context_parts.append(
                    "All contact info has been collected. Now ask the visitor whether they would prefer "
                    "a callback from the team or to book a time directly. Keep it brief and conversational — "
                    "do not offer both as full sentences, just ask which they prefer."
                )
        else:
            missing = _missing_fields(state)
            if missing:
                context_parts.append(
                    f"You MUST ask only for the visitor's {missing[0]}. "
                    f"Do not confirm a callback, send a booking link, or say anything else — "
                    f"only ask for their {missing[0]}."
                )

    if (
        should_nudge
        and not state.get("contact_collected")
        and not state.get("rag_results")  # already handled above for RAG turns
        and intent not in ("booking", "talk_to_human", "off_topic", "booking_clicked", "general_question")
    ):
        context_parts.append(
            "The visitor has been chatting for a few messages. If it feels natural, make a brief "
            "soft offer — invite them to book a consultation or request a callback so the team can "
            "follow up. Never imply an immediate phone connection. One sentence only."
        )

    messages_to_send: list[BaseMessage] = [SystemMessage(content=_build_system_prompt(state))]
    if context_parts:
        messages_to_send.append(SystemMessage(content="Context:\n\n" + "\n\n".join(context_parts)))
    messages_to_send.extend(state.get("messages", []))
    messages_to_send.append(HumanMessage(content=state["query"]))

    try:
        ai_response = await llm.ainvoke(messages_to_send)
        response_text = ai_response.content
    except Exception as exc:
        print(f"[LLM] generate_response failed: {exc}")
        _log_error_event(state["session_id"], state.get("client_id", ""), "generate_response", f"LLM call failed: {exc}")
        response_text = "I'm sorry, I ran into a technical issue. Please try again in a moment."

    used_booking = state.get("used_booking_link", False)
    if booking_url and booking_url in response_text:
        used_booking = True

    result: dict = {
        "response": response_text,
        "used_booking_link": used_booking,
        "step_id": "generate_response",
    }
    if intent == "booking" and used_booking:
        result["action_outcome"] = "booking_link_sent"
    return result


async def log_to_supabase(state: AgentState) -> dict:
    supabase = get_supabase()

    intent = state.get("intent", "")
    contact_collected = state.get("contact_collected", False)
    callback_preference = state.get("callback_preference", "")

    outcome = "abandoned"
    if contact_collected:
        outcome = "contact_captured"
    elif state.get("lead_name"):
        outcome = "partial_contact"
    elif intent == "booking_clicked":
        outcome = "booking_confirmed"
    elif state.get("used_booking_link"):
        outcome = "booking_link_sent"

    # Derive action_outcome from preference when contact is captured via talk_to_human
    action_outcome = state.get("action_outcome", "")
    if contact_collected and intent == "talk_to_human":
        if callback_preference == "callback":
            action_outcome = "callback_requested"
        elif callback_preference == "booking":
            action_outcome = "booking_link_sent"

    session_data: dict = {
        "id": state["session_id"],
        "client_id": state["client_id"],
        "outcome": outcome,
        "timing": "business_hours",
    }
    if intent != "booking_clicked":
        session_data["inquiry_type"] = intent
    for col, key in [
        ("lead_name", "lead_name"),
        ("lead_phone", "lead_phone"),
        ("lead_email", "lead_email"),
        ("inquiry_message", "inquiry_message"),
        ("callback_preference", "callback_preference"),
        ("service_topic", "service_topic"),
    ]:
        if state.get(key):
            session_data[col] = state[key]
    if action_outcome:
        session_data["action_outcome"] = action_outcome

    # inquiry_type tracks the topic (what they asked about), not the action.
    # booking/talk_to_human are actions — they should not overwrite a content intent.
    _content_intents = {"about_company", "service_inquiry", "general_question", "off_topic"}
    _action_intents = {"booking", "talk_to_human"}

    _outcome_rank = {"contact_captured": 4, "partial_contact": 3, "booking_link_sent": 2, "booking_confirmed": 2, "abandoned": 1}
    first_capture = False
    try:
        prior = supabase.table("chat_sessions").select("outcome,inquiry_type").eq("id", state["session_id"]).maybe_single().execute()
        prior_outcome = prior.data.get("outcome") if prior.data else None
        prior_inquiry_type = prior.data.get("inquiry_type") if prior.data else None
        if prior_outcome == "contact_captured":
            first_capture = False
        elif contact_collected:
            first_capture = True
        if _outcome_rank.get(prior_outcome or "", 0) > _outcome_rank.get(outcome, 0):
            session_data["outcome"] = prior_outcome
        # Preserve existing content intent — don't let action intents overwrite it
        if intent in _action_intents and prior_inquiry_type in _content_intents:
            session_data.pop("inquiry_type", None)
    except Exception:
        if contact_collected:
            first_capture = True

    try:
        supabase.table("chat_sessions").upsert(session_data, on_conflict="id").execute()
    except Exception as exc:
        print(f"[DB] chat_sessions upsert failed: {exc}")
        _log_error_event(state["session_id"], state.get("client_id", ""), "log_to_supabase", f"chat_sessions upsert failed: {exc}")

    # Fire notification only on the first turn contact is fully collected
    if first_capture:
        notif_pref = state.get("notification_preference", "email")
        notif_email = (
            state.get("notification_email")
            or state.get("account_email")
            or ""
        )
        if notif_email and notif_pref in ("email", "both"):
            await asyncio.to_thread(_send_email_alert, notif_email, state)

    try:
        supabase.table("chat_messages").insert([
            {"session_id": state["session_id"], "client_id": state["client_id"], "role": "visitor", "content": state["query"]},
            {"session_id": state["session_id"], "client_id": state["client_id"], "role": "bot", "content": state["response"]},
        ]).execute()
    except Exception as exc:
        print(f"[DB] chat_messages insert failed: {exc}")
        _log_error_event(state["session_id"], state.get("client_id", ""), "log_to_supabase", f"chat_messages insert failed: {exc}")

    try:
        supabase.table("chat_events").insert({
            "session_id": state["session_id"],
            "client_id": state["client_id"],
            "step_id": state.get("step_id", "generate_response"),
            "event_type": "message",
            "value": state.get("intent", ""),
        }).execute()
    except Exception as exc:
        print(f"[DB] chat_events insert failed: {exc}")

    return {"step_id": "log_to_supabase"}