-- 小習慣:habits 表(已用 migration 建立,此檔供備份/重建)
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  why text,
  kind text not null default 'body' check (kind in ('body','mind')),
  when_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.habits enable row level security;
drop policy if exists "habits_owner" on public.habits;
create policy "habits_owner" on public.habits for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.habits to authenticated;
