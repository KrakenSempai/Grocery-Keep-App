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
  pack_status text not null default 'opened' check (pack_status in ('sealed', 'opened')),
  quantity integer not null default 1 check (quantity >= 0),
  initial_quantity integer not null default 1 check (initial_quantity >= 0),
  disposition text not null default 'active' check (disposition in ('active', 'used', 'thrown')),
  closed_date date,
  shopping_list boolean not null default false,
  source text default 'photo',
  updated_at timestamptz not null default now()
);

-- Safe upgrade for projects that created the table before package status was added.
alter table public.groceries add column if not exists pack_status text not null default 'opened';
alter table public.groceries drop constraint if exists groceries_pack_status_check;
alter table public.groceries add constraint groceries_pack_status_check check (pack_status in ('sealed', 'opened'));
alter table public.groceries add column if not exists quantity integer not null default 1;
alter table public.groceries drop constraint if exists groceries_quantity_check;
alter table public.groceries add constraint groceries_quantity_check check (quantity >= 0);
alter table public.groceries add column if not exists initial_quantity integer not null default 1;
update public.groceries set initial_quantity = quantity where initial_quantity = 1 and quantity > 1;
alter table public.groceries drop constraint if exists groceries_initial_quantity_check;
alter table public.groceries add constraint groceries_initial_quantity_check check (initial_quantity >= 0);
alter table public.groceries add column if not exists disposition text not null default 'active';
alter table public.groceries drop constraint if exists groceries_disposition_check;
alter table public.groceries add constraint groceries_disposition_check check (disposition in ('active', 'used', 'thrown'));
alter table public.groceries add column if not exists closed_date date;
alter table public.groceries add column if not exists shopping_list boolean not null default false;

create table if not exists public.shopping_list_items (
  id text primary key,
  name text not null,
  added_date date not null default current_date,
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
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'groceries'
  ) then
    alter publication supabase_realtime add table public.groceries;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shopping_list_items'
  ) then
    alter publication supabase_realtime add table public.shopping_list_items;
  end if;
end $$;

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

alter table public.shopping_list_items enable row level security;
grant select, insert, update, delete on table public.shopping_list_items to anon, authenticated;
drop policy if exists "Allow personal shopping list read write" on public.shopping_list_items;
create policy "Allow personal shopping list read write"
  on public.shopping_list_items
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
