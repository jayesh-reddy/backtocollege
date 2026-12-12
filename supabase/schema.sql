-- ==============================================================================
-- Back to COLLEGE — Scalable PostgreSQL + Supabase Storage Schema
-- ==============================================================================
-- Run this entire script in the Supabase SQL Editor to enable multi-device
-- shared storage and database sync (even directly from GitHub Pages).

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

-- 5. Atomic reaction increment RPC for browser/serverless clients
create or replace function public.increment_memory_reaction(
  p_memory_id uuid,
  p_reaction_type text
)
returns void
language plpgsql
security definer
as $$
begin
  if p_reaction_type not in ('heart', 'laugh', 'nostalgic') then
    raise exception 'Invalid reaction type';
  end if;

  insert into public.memory_reactions (memory_id, reaction_type, count)
  values (p_memory_id, p_reaction_type, 1)
  on conflict (memory_id, reaction_type)
  do update set count = public.memory_reactions.count + 1;
end;
$$;

grant execute on function public.increment_memory_reaction(uuid, text) to anon, authenticated;

-- 6. Enable Row Level Security (RLS) with public archive policies
alter table public.uploaders enable row level security;
alter table public.memories enable row level security;
alter table public.memory_feedback enable row level security;
alter table public.memory_reactions enable row level security;
alter table public.saved_memories enable row level security;

drop policy if exists "Public read uploaders" on public.uploaders;
create policy "Public read uploaders" on public.uploaders for select using (true);
drop policy if exists "Public insert uploaders" on public.uploaders;
create policy "Public insert uploaders" on public.uploaders for insert with check (true);
drop policy if exists "Public update uploaders" on public.uploaders;
create policy "Public update uploaders" on public.uploaders for update using (true);

drop policy if exists "Public read memories" on public.memories;
create policy "Public read memories" on public.memories for select using (true);
drop policy if exists "Public insert memories" on public.memories;
create policy "Public insert memories" on public.memories for insert with check (true);

drop policy if exists "Public read feedback" on public.memory_feedback;
create policy "Public read feedback" on public.memory_feedback for select using (true);
drop policy if exists "Public insert feedback" on public.memory_feedback;
create policy "Public insert feedback" on public.memory_feedback for insert with check (true);

drop policy if exists "Public read reactions" on public.memory_reactions;
create policy "Public read reactions" on public.memory_reactions for select using (true);

drop policy if exists "Public read saved" on public.saved_memories;
create policy "Public read saved" on public.saved_memories for select using (true);
drop policy if exists "Public insert saved" on public.saved_memories;
create policy "Public insert saved" on public.saved_memories for insert with check (true);
drop policy if exists "Public delete saved" on public.saved_memories;
create policy "Public delete saved" on public.saved_memories for delete using (true);

-- 7. Public Storage Bucket & Policies for original high-res media + thumbnails
insert into storage.buckets (id, name, public)
values ('college-memories', 'college-memories', true)
on conflict (id) do update set public = true;

do $$
begin
  drop policy if exists "Public view college-memories" on storage.objects;
  create policy "Public view college-memories"
    on storage.objects for select
    using (bucket_id = 'college-memories');

  drop policy if exists "Public upload college-memories" on storage.objects;
  create policy "Public upload college-memories"
    on storage.objects for insert
    with check (bucket_id = 'college-memories');

  drop policy if exists "Public update college-memories" on storage.objects;
  create policy "Public update college-memories"
    on storage.objects for update
    using (bucket_id = 'college-memories');
exception
  when insufficient_privilege then
    raise notice 'Skipped storage.objects policy creation due to privilege level; configure bucket policies in Storage UI if needed.';
end
$$;
