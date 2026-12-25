-- HoldemLab Optional Cloud Sync Schema (Supabase Postgres + Row-Level Security)
-- Paste into the Supabase SQL Editor to enable cross-device sync for /account.

create table if not exists public.hands (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  timestamp bigint not null,
  hand_number integer not null,
  net_bb double precision not null,
  ev_net_bb double precision not null,
  vpip boolean not null default false,
  pfr boolean not null default false,
  saw_flop boolean not null default false,
  went_to_showdown boolean not null default false,
  won_at_showdown boolean not null default false,
  faced_postflop_bet integer not null default 0,
  folded_to_postflop_bet integer not null default 0,
  postflop_bets_raises integer not null default 0,
  postflop_calls integer not null default 0
);

create index if not exists idx_hands_user_timestamp
  on public.hands (user_id, timestamp desc);

alter table public.hands enable row level security;

create policy "hands_select_own" on public.hands
  for select using (auth.uid() = user_id);
create policy "hands_insert_own" on public.hands
  for insert with check (auth.uid() = user_id);
create policy "hands_update_own" on public.hands
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "hands_delete_own" on public.hands
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------

create table if not exists public.decisions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  timestamp bigint not null,
  hand_number integer not null,
  street text not null,
  position text not null,
  hole_text text not null,
  board_text text not null,
  pot_bb double precision not null,
  to_call_bb double precision not null,
  equity double precision not null,
  required_equity double precision not null,
  mdf double precision not null,
  chosen_label text not null,
  best_label text not null,
  chosen_ev_bb double precision not null,
  best_ev_bb double precision not null,
  ev_loss_bb double precision not null,
  grade text not null,
  explanation text not null
);

create index if not exists idx_decisions_user_timestamp
  on public.decisions (user_id, timestamp desc);

alter table public.decisions enable row level security;

create policy "decisions_select_own" on public.decisions
  for select using (auth.uid() = user_id);
create policy "decisions_insert_own" on public.decisions
  for insert with check (auth.uid() = user_id);
create policy "decisions_update_own" on public.decisions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "decisions_delete_own" on public.decisions
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------

create table if not exists public.saved_ranges (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  notation text not null,
  updated_at bigint not null
);

create index if not exists idx_saved_ranges_user_updated
  on public.saved_ranges (user_id, updated_at desc);

alter table public.saved_ranges enable row level security;

create policy "saved_ranges_select_own" on public.saved_ranges
  for select using (auth.uid() = user_id);
create policy "saved_ranges_insert_own" on public.saved_ranges
  for insert with check (auth.uid() = user_id);
create policy "saved_ranges_update_own" on public.saved_ranges
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "saved_ranges_delete_own" on public.saved_ranges
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------

create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, slug)
);

alter table public.lesson_progress enable row level security;

create policy "lesson_progress_select_own" on public.lesson_progress
  for select using (auth.uid() = user_id);
create policy "lesson_progress_insert_own" on public.lesson_progress
  for insert with check (auth.uid() = user_id);
create policy "lesson_progress_update_own" on public.lesson_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "lesson_progress_delete_own" on public.lesson_progress
  for delete using (auth.uid() = user_id);
