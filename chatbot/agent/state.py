from typing import TypedDict
from langchain_core.messages import BaseMessage


class AgentState(TypedDict):
    # Request context
    session_id: str
    client_id: str
    widget_key: str
    widget_enabled: bool

    # Client config — loaded from profiles at request start, never hardcoded
    business_name: str
    business_description: str
    services_offered: list[str]
    booking_url: str
    sms_alert_number: str

    # Conversation
    messages: list[BaseMessage]  # history (excluding current message)
    query: str                   # current user message

    # Intent
    intent: str  # rag_question | general_question | off_topic | booking | talk_to_human

    # RAG
    rag_results: list[dict]

    # Contact collection
    contact_collected: bool
    lead_name: str
    lead_phone: str
    lead_email: str
    inquiry_message: str

    # Output
    response: str
    used_booking_link: bool
    action_outcome: str  # booking_link_sent | callback_requested | info_only
    timing: str          # business_hours | after_hours
    step_id: str