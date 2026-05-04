-- Enable pgvector if not already enabled
create extension if not exists vector;

-- One knowledge base per client
create table if not exists public.knowledge_bases (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.profiles(id) on delete cascade,
  name       text not null default 'Default',
  created_at timestamptz not null default now()
);

-- Source documents (manual text, URL, PDF)
create table if not exists public.knowledge_documents (
  id                uuid primary key default gen_random_uuid(),
  knowledge_base_id uuid not null references public.knowledge_bases(id) on delete cascade,
  client_id         uuid not null,
  title             text,
  source_type       text not null default 'text', -- text | url | pdf
  source_url        text,
  raw_content       text,
  status            text not null default 'pending', -- pending | processing | ready | error
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Chunked + embedded content (1536-dim for text-embedding-3-small)
create table if not exists public.knowledge_chunks (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  client_id   uuid not null,
  content     text not null,
  embedding   vector(1536),
  chunk_index integer not null default 0,
  metadata    jsonb default '{}',
  created_at  timestamptz not null default now()
);

-- Audit log of every RAG search
create table if not exists public.knowledge_queries (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null,
  session_id   uuid,
  query        text not null,
  result_count integer not null default 0,
  created_at   timestamptz not null default now()
);

-- IVFFlat index for fast approximate nearest-neighbour search
create index if not exists knowledge_chunks_embedding_idx
  on public.knowledge_chunks
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- RLS
alter table public.knowledge_bases      enable row level security;
alter table public.knowledge_documents  enable row level security;
alter table public.knowledge_chunks     enable row level security;
alter table public.knowledge_queries    enable row level security;

create policy "owner_select_knowledge_bases"
  on public.knowledge_bases for select
  using (client_id = auth.uid());

create policy "owner_select_knowledge_documents"
  on public.knowledge_documents for select
  using (client_id = auth.uid());

create policy "owner_select_knowledge_chunks"
  on public.knowledge_chunks for select
  using (client_id = auth.uid());

create policy "owner_select_knowledge_queries"
  on public.knowledge_queries for select
  using (client_id = auth.uid());

-- Vector similarity search function called by the Python retriever
drop function if exists match_knowledge_chunks(vector, uuid, integer, double precision);

create or replace function match_knowledge_chunks(
  query_embedding  vector(1536),
  match_client_id  uuid,
  match_count      int     default 5,
  match_threshold  float   default 0.5
)
returns table (
  id          uuid,
  content     text,
  metadata    jsonb,
  similarity  float
)
language plpgsql
as $$
begin
  return query
  select
    kc.id,
    kc.content,
    kc.metadata,
    1 - (kc.embedding <=> query_embedding) as similarity
  from public.knowledge_chunks kc
  where
    kc.client_id = match_client_id
    and 1 - (kc.embedding <=> query_embedding) > match_threshold
  order by kc.embedding <=> query_embedding
  limit match_count;
end;
$$;