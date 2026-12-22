-- PathFinder: what a signed-in person keeps between devices.
-- Run once in the SQL editor of your Supabase project.
--
-- One row per person, holding what the app otherwise keeps in the browser: the CV text, the
-- search settings, the request, the followed applications and the relevance answers.
-- Row-level security makes a row readable and writable by its owner only.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_state enable row level security;

drop policy if exists "own row: read" on public.user_state;
create policy "own row: read" on public.user_state
  for select using (auth.uid() = user_id);

drop policy if exists "own row: insert" on public.user_state;
create policy "own row: insert" on public.user_state
  for insert with check (auth.uid() = user_id);

drop policy if exists "own row: update" on public.user_state;
create policy "own row: update" on public.user_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own row: delete" on public.user_state;
create policy "own row: delete" on public.user_state
  for delete using (auth.uid() = user_id);
