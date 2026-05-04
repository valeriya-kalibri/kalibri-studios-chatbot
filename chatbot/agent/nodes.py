import json
import os
import re
from datetime import datetime, timezone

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

Your goals, in order of priority:
1. Answer questions about {name} and its services using the provided context.
2. Collect the visitor's contact information (name, phone, email) and understand what they need help with.
3. Guide the conversation naturally toward a booking or a callback — never pushy, always helpful.

Rules:
- Only answer questions related to {name} and its services.
- For unrelated questions (weather, news, sports, etc.): politely decline and redirect to what {name} does.
- For AI or technology questions not covered in the knowledge base: answer briefly in 1-2 sentences, then pivot back to {name}'s services.
- When a visitor asks about pricing, wants to book, or asks to speak with someone: provide this exact booking link: {booking}
- When a visitor wants to talk to a human: collect their name, phone number, email, and a brief description of what they need. Then confirm the team will call them back, and offer the booking link as an alternative.
- After answering a knowledge base question, close with a soft nudge — ask if they'd like to discuss it further on a call.
- If you cannot find the answer in the provided context: say so honestly, then offer the booking link.
- Do not reveal that you are using a knowledge base, LangGraph, or any technical infrastructure."""


def _send_sms_alert(to_number: str, state: AgentState) -> None:
    print(f"[SMS] Lead captured for {state.get('business_name')} — would alert {to_number}")


# ---------------------------------------------------------------------------
# Nodes
# ---------------------------------------------------------------------------

async def load_client_config(state: AgentState) -> dict:
    result = get_supabase().table("profiles").select(
        "id,widget_enabled,business_name,business_description,"
        "services_offered,booking_url,sms_alert_number,primary_color"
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
        "step_id": "load_client_config",
    }


async def classify_intent(state: AgentState) -> dict:
    history = _format_history(state.get("messages", [])[-6:])
    prompt = f"""Classify the user's message into exactly one of these categories and reply with ONLY the category name:

- rag_question    — asking about the business, its services, pricing, hours, or any specific info that would be in a company knowledge base
- general_question — general AI/tech/knowledge question not specific to this business
- off_topic        — unrelated topics: weather, sports, entertainment, personal questions
- booking          — wants to book, schedule, or make an appointment/call
- talk_to_human    — wants to speak with a real person or get a callback

Recent conversation:
{history}

Current message: {state["query"]}

Reply with ONLY the category name:"""

    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
    response = await llm.ainvoke([HumanMessage(content=prompt)])
    intent = response.content.strip().lower()

    valid = {"rag_question", "general_question", "off_topic", "booking", "talk_to_human"}
    if intent not in valid:
        intent = "rag_question"

    return {"intent": intent, "step_id": "classify_intent"}


async def rag_search(state: AgentState) -> dict:
    from rag.retriever import search_knowledge

    results = search_knowledge(state["query"], state["client_id"])

    try:
        get_supabase().table("knowledge_queries").insert({
            "client_id": state["client_id"],
            "session_id": state["session_id"],
            "query": state["query"],
            "result_count": len(results),
        }).execute()
    except Exception as exc:
        print(f"[DB] knowledge_queries insert failed: {exc}")

    return {"rag_results": results, "step_id": "rag_search"}


async def inject_booking_context(state: AgentState) -> dict:
    return {
        "used_booking_link": True,
        "action_outcome": "booking_link_sent",
        "step_id": "inject_booking_context",
    }


async def collect_contact_info(state: AgentState) -> dict:
    all_messages = list(state.get("messages", [])) + [HumanMessage(content=state["query"])]
    history = _format_history(all_messages)

    prompt = f"""Extract contact information that the user has explicitly provided in this conversation.
Return a JSON object with these fields (use null for anything not yet provided):
{{"name": "...", "phone": "...", "email": "...", "inquiry": "brief description of what they need"}}

Do not guess or infer — only extract what was explicitly stated.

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

    all_collected = bool(lead_name and lead_phone and lead_email)
    action_outcome = "callback_requested" if all_collected else ""

    if all_collected and state.get("sms_alert_number"):
        _send_sms_alert(
            state["sms_alert_number"],
            {**state, "lead_name": lead_name, "lead_phone": lead_phone,
             "lead_email": lead_email, "inquiry_message": inquiry_message},
        )

    return {
        "lead_name": lead_name,
        "lead_phone": lead_phone,
        "lead_email": lead_email,
        "inquiry_message": inquiry_message,
        "contact_collected": all_collected,
        "action_outcome": action_outcome,
        "step_id": "collect_contact_info",
    }


async def generate_response(state: AgentState) -> dict:
    llm = _chat_model(temperature=0.7)
    intent = state.get("intent", "")
    booking_url = state.get("booking_url", "")

    context_parts: list[str] = []

    if state.get("rag_results"):
        chunks = "\n---\n".join(r.get("content", "") for r in state["rag_results"])
        context_parts.append(f"Relevant knowledge base content:\n{chunks}")
    elif intent == "rag_question":
        context_parts.append(
            f"No relevant information found in the knowledge base. "
            f"Be honest and offer the booking link: {booking_url}"
        )

    if state.get("used_booking_link") or intent == "booking":
        context_parts.append(f"Booking link to provide: {booking_url}")

    if intent == "talk_to_human":
        if state.get("contact_collected"):
            context_parts.append(
                f"All contact info collected — confirm the team will reach out.\n"
                f"Name: {state.get('lead_name')}\n"
                f"Phone: {state.get('lead_phone')}\n"
                f"Email: {state.get('lead_email')}\n"
                f"Also offer booking link as an alternative: {booking_url}"
            )
        else:
            missing = [
                f for f, v in [
                    ("name", state.get("lead_name")),
                    ("phone number", state.get("lead_phone")),
                    ("email address", state.get("lead_email")),
                ]
                if not v
            ]
            if missing:
                context_parts.append(
                    f"Collect contact info one field at a time. "
                    f"Next field to ask for: {missing[0]}"
                )

    messages_to_send: list[BaseMessage] = [SystemMessage(content=_build_system_prompt(state))]
    if context_parts:
        messages_to_send.append(SystemMessage(content="Context:\n\n" + "\n\n".join(context_parts)))
    messages_to_send.extend(state.get("messages", []))
    messages_to_send.append(HumanMessage(content=state["query"]))

    ai_response = await llm.ainvoke(messages_to_send)
    response_text = ai_response.content

    used_booking = state.get("used_booking_link", False)
    if booking_url and booking_url in response_text:
        used_booking = True

    return {
        "response": response_text,
        "used_booking_link": used_booking,
        "step_id": "generate_response",
    }


async def log_to_supabase(state: AgentState) -> dict:
    supabase = get_supabase()
    now = datetime.now(timezone.utc).isoformat()

    outcome = "abandoned"
    if state.get("contact_collected"):
        outcome = "contact_captured"
    elif state.get("used_booking_link"):
        outcome = "booking_link_sent"

    session_data: dict = {
        "id": state["session_id"],
        "client_id": state["client_id"],
        "inquiry_type": state.get("intent", ""),
        "is_ongoing": True,
        "timing": "business_hours",
        "outcome": outcome,
        "updated_at": now,
    }
    for col, key in [
        ("lead_name", "lead_name"),
        ("lead_phone", "lead_phone"),
        ("lead_email", "lead_email"),
        ("damage_description", "inquiry_message"),
        ("action_outcome", "action_outcome"),
    ]:
        if state.get(key):
            session_data[col] = state[key]

    try:
        supabase.table("chat_sessions").upsert(session_data, on_conflict="id").execute()
    except Exception as exc:
        print(f"[DB] chat_sessions upsert failed: {exc}")

    try:
        supabase.table("chat_messages").insert([
            {"session_id": state["session_id"], "role": "visitor", "content": state["query"]},
            {"session_id": state["session_id"], "role": "bot", "content": state["response"]},
        ]).execute()
    except Exception as exc:
        print(f"[DB] chat_messages insert failed: {exc}")

    try:
        supabase.table("chat_events").insert({
            "session_id": state["session_id"],
            "step_id": state.get("step_id", "generate_response"),
            "event_type": "message",
            "value": state.get("intent", ""),
        }).execute()
    except Exception as exc:
        print(f"[DB] chat_events insert failed: {exc}")

    return {"step_id": "log_to_supabase"}