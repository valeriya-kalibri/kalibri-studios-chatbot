ALTER TABLE public.chat_sessions
  ADD COLUMN IF NOT EXISTS service_topic text;