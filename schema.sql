-- ============================================================================
-- Team Hours — database schema
-- Run this in your Supabase project:
--   Supabase dashboard → SQL Editor → New query → paste → Run.
-- Re-running the whole file is SAFE (it uses "if not exists" / "if exists").
-- ============================================================================

-- ---- Profiles: a display name per user --------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  created_at timestamptz not null default now()
);

-- ---- Time entries -----------------------------------------------------------
create table if not exists public.time_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null,
  ended_at   timestamptz,                 -- null = currently clocked in
  project    text,
  note       text,
  created_at timestamptz not null default now()
);

create index if not exists time_entries_user_idx    on public.time_entries (user_id);
create index if not exists time_entries_started_idx on public.time_entries (started_at desc);

-- ---- Tasks: shared daily / weekly to-dos ------------------------------------
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text not null,
  scope       text not null default 'daily' check (scope in ('daily','weekly')),
  period_date date not null,              -- daily: that day; weekly: the Monday
  done        boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists tasks_user_idx   on public.tasks (user_id);
create index if not exists tasks_period_idx on public.tasks (scope, period_date);

-- ============================================================================
-- Row Level Security
-- Model: any signed-in member can READ everything (shared team view),
--        but can only WRITE (insert/update/delete) their own rows.
-- ============================================================================
alter table public.profiles     enable row level security;
alter table public.time_entries enable row level security;
alter table public.tasks        enable row level security;

-- Profiles: everyone signed in can read names; you manage only your own row.
drop policy if exists "read profiles"      on public.profiles;
drop policy if exists "upsert own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
create policy "read profiles"
  on public.profiles for select to authenticated using (true);
create policy "upsert own profile"
  on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "update own profile"
  on public.profiles for update to authenticated using (auth.uid() = id);

-- Time entries: read all, write own.
drop policy if exists "read entries"       on public.time_entries;
drop policy if exists "insert own entries" on public.time_entries;
drop policy if exists "update own entries" on public.time_entries;
drop policy if exists "delete own entries" on public.time_entries;
create policy "read entries"
  on public.time_entries for select to authenticated using (true);
create policy "insert own entries"
  on public.time_entries for insert to authenticated with check (auth.uid() = user_id);
create policy "update own entries"
  on public.time_entries for update to authenticated using (auth.uid() = user_id);
create policy "delete own entries"
  on public.time_entries for delete to authenticated using (auth.uid() = user_id);

-- Tasks: read all, write own.
drop policy if exists "read tasks"       on public.tasks;
drop policy if exists "insert own tasks" on public.tasks;
drop policy if exists "update own tasks" on public.tasks;
drop policy if exists "delete own tasks" on public.tasks;
create policy "read tasks"
  on public.tasks for select to authenticated using (true);
create policy "insert own tasks"
  on public.tasks for insert to authenticated with check (auth.uid() = user_id);
create policy "update own tasks"
  on public.tasks for update to authenticated using (auth.uid() = user_id);
create policy "delete own tasks"
  on public.tasks for delete to authenticated using (auth.uid() = user_id);

-- ---- Realtime: push live updates to all open browsers -----------------------
-- Wrapped so re-running the file doesn't error if the table is already added.
do $$ begin
  alter publication supabase_realtime add table public.time_entries;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table public.tasks;
exception when duplicate_object then null;
end $$;
