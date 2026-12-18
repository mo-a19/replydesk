-- ReplyDesk schema: workspaces, knowledge, conversations.
-- Every table carries workspace_id and is protected by row level security.

create extension if not exists vector with schema extensions;

create schema if not exists private;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  created_at timestamptz not null default now()
);

create table public.members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index members_user_idx on public.members (user_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  body text not null,
  source_url text,
  created_at timestamptz not null default now(),
  unique (workspace_id, id)
);

-- No vector index on purpose. Search is always limited to one workspace, so an
-- exact scan of that workspace is fast and never misses a match. Add an HNSW
-- index when a single workspace passes roughly 50,000 chunks.
create table public.chunks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  document_id uuid not null,
  position integer not null,
  content text not null,
  embedding extensions.vector(1536) not null,
  -- The pair stops a chunk pointing at another workspace's document.
  foreign key (workspace_id, document_id)
    references public.documents (workspace_id, id) on delete cascade
);
create index chunks_document_idx on public.chunks (workspace_id, document_id);

create type public.conversation_status as enum ('ai', 'waiting', 'human', 'resolved');

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- SHA-256 of the visitor's secret. The secret itself is never stored.
  visitor_token_hash text not null,
  status public.conversation_status not null default 'ai',
  handoff_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);
create index conversations_inbox_idx on public.conversations (workspace_id, updated_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  conversation_id uuid not null,
  role text not null check (role in ('customer', 'ai', 'agent')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (workspace_id, conversation_id)
    references public.conversations (workspace_id, id) on delete cascade
);
create index messages_thread_idx on public.messages (workspace_id, conversation_id, created_at);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null,
  primary key (key, window_start)
);

-- Keep conversations sorted by latest activity.
create function private.touch_conversation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  return new;
end $$;
create trigger messages_touch after insert on public.messages
  for each row execute function private.touch_conversation();

-- Security definer avoids the members policy calling itself.
create function private.is_member(p_workspace_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where workspace_id = p_workspace_id and user_id = auth.uid()
  );
$$;

alter table public.workspaces enable row level security;
alter table public.members enable row level security;
alter table public.documents enable row level security;
alter table public.chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.rate_limits enable row level security;

create policy "members read workspace" on public.workspaces
  for select to authenticated using (private.is_member(id));
create policy "read own memberships" on public.members
  for select to authenticated using (user_id = (select auth.uid()));
create policy "members manage documents" on public.documents
  for all to authenticated
  using (private.is_member(workspace_id)) with check (private.is_member(workspace_id));
create policy "members manage chunks" on public.chunks
  for all to authenticated
  using (private.is_member(workspace_id)) with check (private.is_member(workspace_id));
create policy "members read conversations" on public.conversations
  for select to authenticated using (private.is_member(workspace_id));
create policy "members update conversations" on public.conversations
  for update to authenticated
  using (private.is_member(workspace_id)) with check (private.is_member(workspace_id));
create policy "members read messages" on public.messages
  for select to authenticated using (private.is_member(workspace_id));
-- Agents can only write as an agent, never as the AI or the customer.
create policy "members send agent messages" on public.messages
  for insert to authenticated
  with check (private.is_member(workspace_id) and role = 'agent');

-- A new user gets a workspace and becomes its first member in one step.
create function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_base text;
begin
  if v_user is null then raise exception 'not signed in'; end if;
  -- One at a time per user, so a double click cannot create two.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  select workspace_id into v_id from public.members
    where user_id = v_user order by created_at limit 1;
  if v_id is not null then return v_id; end if;

  v_base := trim(both '-' from left(regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g'), 40));
  insert into public.workspaces (name, slug)
    values (trim(p_name), concat_ws('-', nullif(v_base, ''), left(gen_random_uuid()::text, 8)))
    returning id into v_id;
  insert into public.members (workspace_id, user_id) values (v_id, v_user);
  return v_id;
end $$;

-- Saves a document and its chunks together, so a failure leaves neither behind.
create function public.add_document(
  p_workspace_id uuid, p_title text, p_body text, p_source_url text, p_chunks jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.documents (workspace_id, title, body, source_url)
    values (p_workspace_id, p_title, p_body, p_source_url) returning id into v_id;
  insert into public.chunks (workspace_id, document_id, position, content, embedding)
    select p_workspace_id, v_id, (c.ordinality - 1)::int, c.value ->> 'content',
           (c.value ->> 'embedding')::extensions.vector
    from jsonb_array_elements(p_chunks) with ordinality as c;
  return v_id;
end $$;

create function public.match_chunks(
  p_workspace_id uuid, p_embedding extensions.vector, p_limit integer, p_min_similarity double precision
) returns table (
  chunk_id uuid, document_id uuid, title text, source_url text, content text, similarity double precision
)
language sql stable security invoker set search_path = '' as $$
  select c.id, d.id, d.title, d.source_url, c.content,
         1 - (c.embedding operator(extensions.<=>) p_embedding)
  from public.chunks c
  join public.documents d on d.workspace_id = c.workspace_id and d.id = c.document_id
  where c.workspace_id = p_workspace_id
    and 1 - (c.embedding operator(extensions.<=>) p_embedding) >= p_min_similarity
  order by c.embedding operator(extensions.<=>) p_embedding
  limit least(p_limit, 20);
$$;

-- Fixed-window counter. Returns false once the limit is passed.
create function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_start timestamptz := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  delete from public.rate_limits where key = p_key and window_start < v_start;
  insert into public.rate_limits as r (key, window_start, hits) values (p_key, v_start, 1)
    on conflict (key, window_start) do update set hits = r.hits + 1
    returning hits into v_hits;
  return v_hits <= p_limit;
end $$;

-- Grants are explicit. Visitors (anon) get nothing: the chat goes through the server.
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public;

grant usage on schema public to authenticated, service_role;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid) to authenticated;
grant select on public.workspaces, public.members, public.conversations to authenticated;
grant select, insert, delete on public.documents, public.chunks to authenticated;
grant update (status, handoff_reason) on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.add_document(uuid, text, text, text, jsonb) to authenticated;

grant all on all tables in schema public to service_role;
grant execute on function public.match_chunks(uuid, extensions.vector, integer, double precision) to service_role;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
