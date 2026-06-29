import asyncio
import os
import uuid

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from langchain_core.messages import AIMessage, HumanMessage
from pydantic import BaseModel

from agent.graph import graph
from agent.state import AgentState
from db.supabase_client import get_supabase
from rag.embedder import embed_text

app = FastAPI(title="Kalibri Chatbot API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    widget_key: str
    session_id: str | None = None
    message: str


class IngestRequest(BaseModel):
    widget_key: str
    document_id: str
    content: str
    metadata: dict = {}


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.post("/chat")
async def chat(req: ChatRequest):
    session_id = req.session_id or str(uuid.uuid4())
    supabase = get_supabase()

    # Load conversation history and any previously captured lead fields
    history_res, session_res = await asyncio.gather(
        asyncio.to_thread(
            lambda: supabase.table("chat_messages")
                .select("role,content")
                .eq("session_id", session_id)
                .order("created_at")
                .execute()
        ),
        asyncio.to_thread(
            lambda: supabase.table("chat_sessions")
                .select("lead_name,lead_phone,lead_email,inquiry_message,callback_preference")
                .eq("id", session_id)
                .maybe_single()
                .execute()
        ),
    )

    messages = []
    for row in history_res.data or []:
        if row["role"] == "visitor":
            messages.append(HumanMessage(content=row["content"]))
        elif row["role"] == "bot":
            messages.append(AIMessage(content=row["content"]))

    prior = session_res.data or {}
    lead_name = prior.get("lead_name") or ""
    lead_phone = prior.get("lead_phone") or ""
    lead_email = prior.get("lead_email") or ""

    initial_state: AgentState = {
        "session_id": session_id,
        "client_id": "",
        "widget_key": req.widget_key,
        "widget_enabled": True,
        "business_name": "",
        "business_description": "",
        "services_offered": [],
        "booking_url": "",
        "sms_alert_number": "",
        "messages": messages,
        "query": req.message,
        "intent": "",
        "rag_results": [],
        "service_topic": "",
        "contact_collected": bool(lead_name and lead_phone and lead_email),
        "lead_name": lead_name,
        "lead_phone": lead_phone,
        "lead_email": lead_email,
        "inquiry_message": prior.get("inquiry_message") or "",
        "callback_preference": prior.get("callback_preference") or "",
        "notification_preference": "",
        "notification_email": "",
        "account_email": "",
        "response": "",
        "used_booking_link": False,
        "action_outcome": "",
        "timing": "",
        "step_id": "",
    }

    result = await graph.ainvoke(initial_state)

    return {
        "session_id": session_id,
        "response": result.get("response", ""),
        "used_booking_link": result.get("used_booking_link", False),
    }


@app.get("/widget-config")
async def widget_config(key: str):
    result = (
        get_supabase()
        .table("profiles")
        .select("business_name,primary_color,widget_enabled,logo_url")
        .eq("widget_key", key)
        .maybe_single()
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Widget key not found")
    return result.data


@app.get("/session/{session_id}/messages")
async def get_messages(session_id: str):
    result = (
        get_supabase()
        .table("chat_messages")
        .select("*")
        .eq("session_id", session_id)
        .order("created_at")
        .execute()
    )
    return {"messages": result.data or []}


@app.post("/kb/ingest")
async def kb_ingest(req: IngestRequest):
    supabase = get_supabase()

    # Resolve client_id from widget_key — same auth pattern as /chat
    profile = (
        supabase.table("profiles")
        .select("id")
        .eq("widget_key", req.widget_key)
        .maybe_single()
        .execute()
    )
    if not profile.data:
        raise HTTPException(status_code=401, detail="Invalid widget key")

    client_id = profile.data["id"]
    chunks = _chunk_text(req.content)
    rows = []
    for i, chunk in enumerate(chunks):
        embedding = embed_text(chunk)
        rows.append({
            "id": str(uuid.uuid4()),
            "client_id": client_id,
            "document_id": req.document_id,
            "content": chunk,
            "embedding": embedding,
            "chunk_index": i,
            "metadata": req.metadata,
        })

    supabase.table("knowledge_chunks").insert(rows).execute()
    return {"chunks_created": len(rows)}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _chunk_text(text: str, max_chars: int = 1500) -> list[str]:
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    chunks: list[str] = []
    current = ""
    for para in paragraphs:
        if current and len(current) + len(para) + 2 > max_chars:
            chunks.append(current)
            current = para
        else:
            current = (current + "\n\n" + para).strip() if current else para
    if current:
        chunks.append(current)
    return chunks or [text]


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)