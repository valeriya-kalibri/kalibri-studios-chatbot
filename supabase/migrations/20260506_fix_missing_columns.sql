-- Add columns missing from knowledge_chunks and knowledge_queries.
-- chat_sessions, chat_messages, chat_events already have the correct schema.

-- knowledge_chunks: metadata column referenced by match_knowledge_chunks RPC
alter table public.knowledge_chunks
  add column if not exists metadata jsonb default '{}';

-- knowledge_queries: columns the agent writes
alter table public.knowledge_queries
  add column if not exists query        text,
  add column if not exists result_count integer default 0,
  add column if not exists session_id   uuid;