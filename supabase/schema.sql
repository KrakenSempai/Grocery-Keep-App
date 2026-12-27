-- ============================================================
-- FreshKeep — Supabase Database & Storage Setup
-- Paste this into Supabase Dashboard -> SQL Editor -> Run
-- ============================================================

create table if not exists public.groceries (
  id text primary key,
  name text not null,
  image_url text default '',
  emoji text default '🛒',
  added_date date not null default current_date,
  start_date date not null default current_date,
  mfg_provided boolean not null default false,
  expiry_date date not null,
  reminder_enabled boolean not null default true,
  source text default 'photo',
  updated_at timestamptz not null default now()
);

-- Enable automatic updated_at timestamp
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_groceries_updated_at on public.groceries;
create trigger trg_groceries_updated_at
  before update on public.groceries
  for each row execute function public.set_updated_at();

-- Enable Realtime sync across laptop & phone
alter publication supabase_realtime add table public.groceries;

-- Enable Row Level Security (RLS)
alter table public.groceries enable row level security;

-- Grant table privileges to Supabase API roles (required on newer Supabase projects)
grant select, insert, update, delete on table public.groceries to anon, authenticated;

-- Quick-start policy for personal single-household use (no login screen).
-- TIP: For multi-user/public apps, replace with Supabase Auth + user_id checks.
drop policy if exists "Allow personal read write" on public.groceries;
create policy "Allow personal read write"
  on public.groceries
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- Storage bucket for compressed grocery photos
insert into storage.buckets (id, name, public)
values ('grocery-photos', 'grocery-photos', true)
on conflict (id) do nothing;

drop policy if exists "Public photo read" on storage.objects;
create policy "Public photo read"
  on storage.objects for select
  using (bucket_id = 'grocery-photos');

drop policy if exists "Public photo upload" on storage.objects;
create policy "Public photo upload"
  on storage.objects for insert
  with check (bucket_id = 'grocery-photos');

drop policy if exists "Public photo update" on storage.objects;
create policy "Public photo update"
  on storage.objects for update
  using (bucket_id = 'grocery-photos');

drop policy if exists "Public photo delete" on storage.objects;
create policy "Public photo delete"
  on storage.objects for delete
  using (bucket_id = 'grocery-photos');
