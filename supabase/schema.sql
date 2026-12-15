-- 請記得我在哪：Supabase 資料表、權限與照片空間
-- 用法：Supabase 後台 → SQL Editor → New query → 整份貼上 → Run。
-- 可以重複執行，不會刪掉已有的資料。

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id uuid references public.locations(id) on delete restrict,
  name text not null,
  note text not null default '',
  photos text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  category_id uuid references public.categories(id) on delete set null,
  location_id uuid references public.locations(id) on delete set null,
  stored_at date not null default current_date,
  quantity int not null default 1,
  tags text[] not null default '{}',
  note text not null default '',
  photos text[] not null default '{}',
  expires_at date,
  lent_to text,
  lent_at date,
  moved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.moves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  from_path text not null default '',
  to_path text not null default '',
  note text not null default '',
  moved_at timestamptz not null default now()
);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists items_user_idx on public.items(user_id);
create index if not exists locations_user_idx on public.locations(user_id);
create index if not exists moves_item_idx on public.moves(item_id);

-- 讓登入的使用者可以透過 API 存取這四張表
-- （建立專案時沒勾「Grant API access to new tables automatically」也沒關係）
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.categories, public.locations, public.items, public.moves, public.tags to authenticated;

-- 每個人只能看到、修改自己的資料
alter table public.categories enable row level security;
alter table public.locations  enable row level security;
alter table public.items      enable row level security;
alter table public.moves      enable row level security;
alter table public.tags       enable row level security;

drop policy if exists "own rows" on public.tags;
create policy "own rows" on public.tags for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own rows" on public.categories;
drop policy if exists "own rows" on public.locations;
drop policy if exists "own rows" on public.items;
drop policy if exists "own rows" on public.moves;
create policy "own rows" on public.categories for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.locations  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.items      for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.moves      for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 照片空間（不公開，只有本人能讀寫自己資料夾裡的照片）
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists "own photos select" on storage.objects;
drop policy if exists "own photos insert" on storage.objects;
drop policy if exists "own photos update" on storage.objects;
drop policy if exists "own photos delete" on storage.objects;
create policy "own photos select" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos update" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
