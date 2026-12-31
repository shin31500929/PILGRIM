-- 自分で名前を付けて作るリスト（「行きたい」とは別に、いくつでも作れる）

create table public.shrine_lists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 30),
  created_at  timestamptz not null default now(),
  unique (user_id, name)
);

create table public.shrine_list_items (
  list_id     uuid not null references public.shrine_lists (id) on delete cascade,
  shrine_id   uuid not null references public.shrines (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (list_id, shrine_id)
);

create index shrine_list_items_shrine_id_idx on public.shrine_list_items (shrine_id);

alter table public.shrine_lists enable row level security;
alter table public.shrine_list_items enable row level security;

grant select, insert, update, delete on public.shrine_lists to authenticated;
grant select, insert, delete on public.shrine_list_items to authenticated;

create policy "shrine_lists: owner can select" on public.shrine_lists
  for select to authenticated using (user_id = (select auth.uid()));
create policy "shrine_lists: owner can insert" on public.shrine_lists
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "shrine_lists: owner can update" on public.shrine_lists
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "shrine_lists: owner can delete" on public.shrine_lists
  for delete to authenticated using (user_id = (select auth.uid()));

-- 中身を読み書きできるのは、リストの持ち主だけ
create policy "shrine_list_items: list owner can select" on public.shrine_list_items
  for select to authenticated using (
    exists (
      select 1 from public.shrine_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  );
create policy "shrine_list_items: list owner can insert" on public.shrine_list_items
  for insert to authenticated with check (
    exists (
      select 1 from public.shrine_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.shrines s
      where s.id = shrine_id and (s.user_id is null or s.user_id = (select auth.uid()))
    )
  );
create policy "shrine_list_items: list owner can delete" on public.shrine_list_items
  for delete to authenticated using (
    exists (
      select 1 from public.shrine_lists l
      where l.id = list_id and l.user_id = (select auth.uid())
    )
  );

-- 地図: リストでしぼり込めるようにする（引数が増えるので作り直す。これまでの呼び出し方も使える）
drop function public.map_shrines(
  double precision, double precision, double precision, double precision,
  public.shrine_kind[], text, boolean, integer, boolean, boolean
);

create function public.map_shrines(
  south double precision,
  west double precision,
  north double precision,
  east double precision,
  kinds public.shrine_kind[] default null,
  pref text default null,
  -- null=すべて, true=参拝済み・御朱印あり, false=未参拝
  recorded boolean default null,
  max_rows integer default 3000,
  -- true=「行きたい」に入れた寺社だけ
  only_wished boolean default false,
  -- true=自分に関わる寺社（参拝済み・御朱印あり・行きたい）だけ
  only_mine boolean default false,
  -- 指定すると、そのリストに入れた寺社だけ
  only_list uuid default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with my_visits as materialized (
    select distinct shrine_id from public.visits where user_id = (select auth.uid())
  ),
  my_goshuin as materialized (
    select distinct shrine_id from public.goshuin where user_id = (select auth.uid())
  ),
  my_wishlist as materialized (
    select shrine_id from public.wishlist where user_id = (select auth.uid())
  ),
  list_items as materialized (
    select shrine_id from public.shrine_list_items where list_id = only_list
  ),
  matched as (
    select s.id, s.name, s.kind, s.latitude, s.longitude, s.location_precision,
           s.osm_ref is not null as from_osm,
           s.id in (select shrine_id from my_visits) as visited,
           s.id in (select shrine_id from my_goshuin) as has_goshuin,
           s.id in (select shrine_id from my_wishlist) as wished
    from public.shrines s
    where s.latitude between south and north
      and s.longitude between west and east
      and (kinds is null or s.kind = any (kinds))
      and (pref is null or s.prefecture = pref)
      and (only_list is null or s.id in (select shrine_id from list_items))
  ),
  filtered as (
    select * from matched m
    where (recorded is null or (m.visited or m.has_goshuin) = recorded)
      and (not only_wished or m.wished)
      and (not only_mine or m.visited or m.has_goshuin or m.wished)
  ),
  limited as (
    select * from filtered f
    -- 件数が多いときも、自分に関わる寺社は必ず含める
    order by (f.visited or f.has_goshuin or f.wished) desc, f.id
    limit least(greatest(max_rows, 1), 5000)
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'shrines', coalesce((select jsonb_agg(to_jsonb(l)) from limited l), '[]'::jsonb)
  );
$$;
