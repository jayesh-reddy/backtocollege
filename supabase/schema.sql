-- ==============================================================================
-- Back to COLLEGE — Scalable PostgreSQL + Supabase Storage Schema
-- ==============================================================================
-- Run this in Supabase SQL Editor (or any PostgreSQL 15+ database) when
-- deploying with DB_MODE=postgres and STORAGE_MODE=supabase (or s3).

create extension if not exists "pgcrypto";

-- 1. Uploaders / Students table (keyed by normalized uppercase Register Number)
create table if not exists public.uploaders (
  register_number text primary key,
  name text not null,
  batch text default '',
  department text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Memories table (images & videos with original + thumbnail storage keys)
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  register_number text not null references public.uploaders(register_number) on delete cascade,
  uploader_name text not null,
  batch text default '',
  department text default '',
  event_tag text default 'Campus',
  caption text default '',
  media_type text not null check (media_type in ('image', 'video')),
  mime_type text not null,
  original_filename text not null,
  file_size bigint not null default 0,
  width integer,
  height integer,
  duration_seconds numeric(10, 2),
  storage_key text not null,
  thumbnail_key text,
  storage_provider text not null default 'supabase',
  created_at timestamptz not null default now()
);

create index if not exists idx_memories_reg_no on public.memories (register_number, created_at asc);
create index if not exists idx_memories_created_at on public.memories (created_at desc);
create index if not exists idx_memories_event_tag on public.memories (event_tag);
create index if not exists idx_memories_media_type on public.memories (media_type);

-- 3. Feedback & Reactions per Memory
create table if not exists public.memory_feedback (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories(id) on delete cascade,
  author_name text default 'Anonymous Alumnus',
  comment text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_feedback_memory on public.memory_feedback (memory_id, created_at desc);

create table if not exists public.memory_reactions (
  memory_id uuid not null references public.memories(id) on delete cascade,
  reaction_type text not null check (reaction_type in ('heart', 'laugh', 'nostalgic')),
  count bigint not null default 0,
  primary key (memory_id, reaction_type)
);

-- 4. Saved / Bookmarked Memories per Visitor Collection Key
create table if not exists public.saved_memories (
  visitor_id text not null,
  memory_id uuid not null references public.memories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (visitor_id, memory_id)
);

-- 5. Storage Bucket Setup (for Supabase Storage)
insert into storage.buckets (id, name, public)
values ('college-memories', 'college-memories', true)
on conflict (id) do nothing;
