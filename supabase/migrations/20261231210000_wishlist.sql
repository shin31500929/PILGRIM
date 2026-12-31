-- 「行きたい」リスト: 気になる寺社を保存し、地図で見分けられるようにする

create table public.wishlist (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  shrine_id   uuid not null references public.shrines (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, shrine_id)
);

create index wishlist_shrine_id_idx on public.wishlist (shrine_id);

alter table public.wishlist enable row level security;

grant select, insert, delete on public.wishlist to authenticated;

create policy "wishlist: owner can select" on public.wishlist
  for select to authenticated using (user_id = (select auth.uid()));
create policy "wishlist: owner can insert" on public.wishlist
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.shrines s
      where s.id = shrine_id and (s.user_id is null or s.user_id = (select auth.uid()))
    )
  );
create policy "wishlist: owner can delete" on public.wishlist
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 地図: 「行きたい」かどうか（wished）を返し、しぼり込めるようにする
-- ---------------------------------------------------------------------------

-- 引数が増えるので作り直す（追加した引数には既定値があり、これまでの呼び出し方もそのまま使える）
drop function public.map_shrines(
  double precision, double precision, double precision, double precision,
  public.shrine_kind[], text, boolean, integer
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
  only_mine boolean default false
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
