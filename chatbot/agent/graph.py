from langgraph.graph import END, StateGraph

from agent.nodes import (
    classify_intent,
    collect_contact_info,
    generate_response,
    inject_booking_context,
    load_client_config,
    log_to_supabase,
    rag_search,
)
from agent.state import AgentState


def _route_after_load(state: AgentState) -> str:
    if not state.get("widget_enabled", True) or not state.get("client_id"):
        return "disabled"
    return "classify_intent"


def _route_after_classify(state: AgentState) -> str:
    intent = state.get("intent", "general_question")
    return {
        "rag_question": "rag_search",
        "booking": "inject_booking_context",
        "talk_to_human": "collect_contact_info",
    }.get(intent, "generate_response")


def build_graph():
    g = StateGraph(AgentState)

    g.add_node("load_client_config", load_client_config)
    g.add_node("classify_intent", classify_intent)
    g.add_node("rag_search", rag_search)
    g.add_node("inject_booking_context", inject_booking_context)
    g.add_node("collect_contact_info", collect_contact_info)
    g.add_node("generate_response", generate_response)
    g.add_node("log_to_supabase", log_to_supabase)

    g.set_entry_point("load_client_config")

    g.add_conditional_edges(
        "load_client_config",
        _route_after_load,
        {"disabled": END, "classify_intent": "classify_intent"},
    )
    g.add_conditional_edges(
        "classify_intent",
        _route_after_classify,
        {
            "rag_search": "rag_search",
            "inject_booking_context": "inject_booking_context",
            "collect_contact_info": "collect_contact_info",
            "generate_response": "generate_response",
        },
    )

    g.add_edge("rag_search", "generate_response")
    g.add_edge("inject_booking_context", "generate_response")
    g.add_edge("collect_contact_info", "generate_response")
    g.add_edge("generate_response", "log_to_supabase")
    g.add_edge("log_to_supabase", END)

    return g.compile()


graph = build_graph()