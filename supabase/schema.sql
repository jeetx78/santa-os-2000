-- SANTA OS 2000 — Supabase production schema
-- Run this once in the Supabase SQL Editor for a fresh project.
-- All table access is routed through this Next.js server's service-role API.
-- The service-role key must NEVER be put in a NEXT_PUBLIC_ variable or committed.

create extension if not exists pgcrypto;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  event_start date,
  event_end date,
  exchange_date date,
  gift_budget text not null default '',
  assignments_published boolean not null default false,
  admin_user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  -- NULL until the invite holder activates their account.
  auth_user_id uuid unique references auth.users(id) on delete set null,
  display_name text not null,
  bio text not null default '',
  avatar_path text,
  wishlist_public boolean not null default true,
  created_at timestamptz not null default now(),
  unique (event_id, id)
);

create table if not exists public.participant_invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null,
  code_hash text not null unique,
  login_email text not null unique,
  expires_at timestamptz,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (event_id, participant_id)
    references public.participants(event_id, id) on delete cascade
);


-- Upgrade compatibility for the earlier prototype's starter schema.
alter table public.participants alter column auth_user_id drop not null;
alter table public.participant_invites add column if not exists login_email text;
update public.participant_invites
set login_email = 'participant-' || participant_id::text || '@login.santaos.example.com'
where login_email is null;
alter table public.participant_invites alter column login_email set not null;
create unique index if not exists participant_invites_login_email_uidx
  on public.participant_invites(login_email);

create table if not exists public.gift_preferences (
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null,
  rank smallint not null check (rank between 1 and 3),
  preferred_participant_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (participant_id, rank),
  unique (participant_id, preferred_participant_id),
  check (participant_id <> preferred_participant_id),
  foreign key (event_id, participant_id)
    references public.participants(event_id, id) on delete cascade,
  foreign key (event_id, preferred_participant_id)
    references public.participants(event_id, id) on delete cascade
);

create table if not exists public.santa_assignments (
  event_id uuid not null references public.events(id) on delete cascade,
  giver_id uuid not null,
  -- Nullable while the organiser is drafting a match; publication validates completeness.
  recipient_id uuid,
  roast_recipient_id uuid,
  created_at timestamptz not null default now(),
  primary key (event_id, giver_id),
  unique (event_id, recipient_id),
  unique (event_id, roast_recipient_id),
  check (recipient_id is null or giver_id <> recipient_id),
  check (roast_recipient_id is null or giver_id <> roast_recipient_id),
  foreign key (event_id, giver_id)
    references public.participants(event_id, id) on delete cascade,
  foreign key (event_id, recipient_id)
    references public.participants(event_id, id) on delete cascade,
  foreign key (event_id, roast_recipient_id)
    references public.participants(event_id, id) on delete cascade
);

alter table public.santa_assignments alter column recipient_id drop not null;

create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null,
  item_name text not null,
  description text not null default '',
  budget_hint text not null default '',
  product_url text,
  priority text not null default 'Would love'
    check (priority in ('Dream gift', 'Would love', 'Nice to have')),
  photo_path text,
  created_at timestamptz not null default now(),
  foreign key (event_id, participant_id)
    references public.participants(event_id, id) on delete cascade
);

create table if not exists public.santa_messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  sender_id uuid not null,
  recipient_id uuid not null,
  message_kind text not null check (message_kind in ('note', 'roast')),
  body text not null check (char_length(body) between 1 and 2000),
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  foreign key (event_id, sender_id)
    references public.participants(event_id, id) on delete cascade,
  foreign key (event_id, recipient_id)
    references public.participants(event_id, id) on delete cascade
);

create table if not exists public.connection_questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  prompt text not null,
  is_active boolean not null default true,
  revealed_at timestamptz,
  correct_participant_id uuid,
  created_at timestamptz not null default now(),
  unique (event_id, id),
  foreign key (event_id, correct_participant_id)
    references public.participants(event_id, id) on delete set null (correct_participant_id)
);

create table if not exists public.connection_answers (
  event_id uuid not null references public.events(id) on delete cascade,
  question_id uuid not null,
  participant_id uuid not null,
  answer_participant_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (question_id, participant_id),
  check (participant_id <> answer_participant_id),
  foreign key (event_id, question_id)
    references public.connection_questions(event_id, id) on delete cascade,
  foreign key (event_id, participant_id)
    references public.participants(event_id, id) on delete cascade,
  foreign key (event_id, answer_participant_id)
    references public.participants(event_id, id) on delete cascade
);

create table if not exists public.mission_progress (
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null,
  task_id text not null check (task_id in ('gift', 'wrapped', 'exchange')),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (participant_id, task_id),
  foreign key (event_id, participant_id)
    references public.participants(event_id, id) on delete cascade
);

create index if not exists participants_event_idx on public.participants(event_id);
create index if not exists invites_hash_idx on public.participant_invites(code_hash);
create index if not exists preferences_event_participant_idx on public.gift_preferences(event_id, participant_id);
create index if not exists assignments_event_giver_idx on public.santa_assignments(event_id, giver_id);
create index if not exists wishlist_event_owner_idx on public.wishlist_items(event_id, participant_id);
create index if not exists messages_event_recipient_idx on public.santa_messages(event_id, recipient_id, created_at desc);
create index if not exists messages_event_sender_idx on public.santa_messages(event_id, sender_id, created_at desc);
create index if not exists answers_event_question_idx on public.connection_answers(event_id, question_id);
create index if not exists mission_event_participant_idx on public.mission_progress(event_id, participant_id);

-- Login throttling is database-backed so it works across serverless instances.
create table if not exists public.auth_login_attempts (
  key_hash text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0,
  updated_at timestamptz not null default now()
);

create or replace function public.allow_santa_login(p_key_hash text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_attempts integer;
begin
  insert into public.auth_login_attempts (key_hash, window_started_at, attempts, updated_at)
  values (p_key_hash, now(), 1, now())
  on conflict (key_hash) do update
    set attempts = case
      when public.auth_login_attempts.window_started_at < now() - interval '15 minutes' then 1
      else public.auth_login_attempts.attempts + 1
    end,
    window_started_at = case
      when public.auth_login_attempts.window_started_at < now() - interval '15 minutes' then now()
      else public.auth_login_attempts.window_started_at
    end,
    updated_at = now()
  returning attempts into current_attempts;
  return current_attempts <= 10;
end;
$$;
revoke all on function public.allow_santa_login(text) from public, anon, authenticated;
grant execute on function public.allow_santa_login(text) to service_role;

-- Retire helper RPCs from the earlier starter schema. Those functions were intended for
-- direct client/RLS access; this build routes every read through the scoped Next.js API.
-- Revoke them explicitly when upgrading a project that previously ran the starter schema.
do $$
begin
  if to_regprocedure('public.is_event_admin(uuid)') is not null then
    execute 'revoke all on function public.is_event_admin(uuid) from public, anon, authenticated';
  end if;
  if to_regprocedure('public.my_participant_id(uuid)') is not null then
    execute 'revoke all on function public.my_participant_id(uuid) from public, anon, authenticated';
  end if;
  if to_regprocedure('public.is_event_member(uuid)') is not null then
    execute 'revoke all on function public.is_event_member(uuid) from public, anon, authenticated';
  end if;
  if to_regprocedure('public.get_my_santa_inbox(uuid)') is not null then
    execute 'revoke all on function public.get_my_santa_inbox(uuid) from public, anon, authenticated';
  end if;
  if to_regprocedure('public.get_my_connection_questions(uuid)') is not null then
    execute 'revoke all on function public.get_my_connection_questions(uuid) from public, anon, authenticated';
  end if;
end $$;

-- Keep every application table inaccessible to browser roles. The Next.js API authenticates
-- users, applies participant/admin scope, and uses the server-only service role to query data.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'events', 'participants', 'participant_invites', 'gift_preferences', 'santa_assignments',
    'wishlist_items', 'santa_messages', 'connection_questions', 'connection_answers',
    'mission_progress', 'auth_login_attempts'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from anon, authenticated', table_name);
    execute format('grant all on table public.%I to service_role', table_name);
  end loop;
end $$;

-- Private media bucket. Uploads and signed URLs are issued only by authenticated server routes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('santa-media', 'santa-media', false, 3145728, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 3145728,
  allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

-- No storage.objects policies are granted to anon/authenticated. Service role performs uploads
-- and generates short-lived signed URLs only after the API verifies event permissions.
