HOW TO START LOCAL ENVIRONMENT

Terminal 1 — Next.js frontend (from project root):
  npm run dev
  → Visit http://localhost:3000

Terminal 2 — Python LangGraph backend:
  cd chatbot
  source .venv/bin/activate          # Mac/Linux
  # .venv\Scripts\activate           # Windows
  python -m uvicorn main:app --reload --port 8000

First time setup (Python):
  cd chatbot
  python -m venv .venv
  source .venv/bin/activate
  pip install -r requirements.txt
  cp .env.example .env               # then fill in your keys

Required env vars in chatbot/.env:
  SUPABASE_URL=
  SUPABASE_SERVICE_ROLE_KEY=
  OPENAI_API_KEY=

Optional env vars in chatbot/.env:
  CHAT_MODEL=gpt-4o                  # defaults to gpt-4o
  SMTP_HOST=                         # for lead email alerts
  SMTP_PORT=587
  SMTP_USER=
  SMTP_PASSWORD=
  SMTP_FROM=

In .env.local (Next.js), set:
  NEXT_PUBLIC_CHATBOT_API_URL=http://localhost:8000


HOW TO TEST WIDGET ON FAKE LOCAL WEBSITE

1. Run npm run dev (Terminal 1)
2. Run Python backend on port 8000 (Terminal 2)
3. Open public/widget-test.html
4. Replace YOUR_WIDGET_KEY with a real widget_key from profiles
5. Open http://localhost:3000/widget-test.html — chat bubble should appear


DEPLOYED URLS (PRODUCTION)

Next.js app:     https://k-ai.kalibristudios.ai  (Vercel)
Python backend:  https://kalibri-studios-chatbot-production.up.railway.app  (Railway)

To point local Next.js at production backend:
  NEXT_PUBLIC_CHATBOT_API_URL=https://kalibri-studios-chatbot-production.up.railway.app


RAILWAY DEPLOYMENT (Python backend)

Railway uses the Procfile:
  web: uvicorn main:app --host 0.0.0.0 --port $PORT

Health check endpoint: GET /health → {"status": "ok"}
