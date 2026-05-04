HOW TO START LOCAL ENVIRONMENT

Terminal 1 — Next.js frontend


# from project root
npm run dev
Terminal 2 — Python LangGraph backend

# langgraph part
cd "D:\KALIBRI_STUDIOS_AI\AI_PROJECTS\INTERNAL\kalibri-studios-chatbot\chatbot"
.\.venv\Scripts\activate
langgraph dev


python -m uvicorn main:app --reload --port 8000


# First time only: create a virtual environment
python -m venv .venv

# Activate it
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # Mac/Linux

# First time only: install dependencies
pip install -r requirements.txt

# Copy and fill in the env file
copy .env.example .env        # then open .env and add your keys

# Start the server
uvicorn main:app --reload --port 8000
Then in your .env.local (Next.js side), add:


NEXT_PUBLIC_CHATBOT_API_URL=http://localhost:8000