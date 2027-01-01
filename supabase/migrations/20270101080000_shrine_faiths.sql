-- 神社の系統（稲荷信仰など）と寺院の宗派（曹洞宗など）でしぼり込めるようにする
--
-- 系統・宗派は、寺社の行が入るときにデータベースが自動で決める（faiths 列）。取り込み済みの
-- 寺社にもこのマイグレーションで付くので、寺社データを取り込み直す必要はない。
--
-- - 神社: 名称から決める（「〇〇稲荷神社」→ 稲荷信仰）。名称に表れない神社は other_shrine
-- - 寺院: OpenStreetMap の宗派（denomination）、名称に入っている宗派名、主な本山・有名な寺院の
--   一覧から決める。宗派の情報がない寺院は unknown_temple（名称からは推測しない）
--
-- コードの一覧と表示名は src/lib/faith.ts にある。増やすときは両方をそろえる

-- 約18万件に付けるので、途中で時間切れにならないようにする
set statement_timeout = '10min';

create function public.shrine_faiths(
  kind public.shrine_kind,
  name text,
  denomination text,
  prefecture text,
  address text
)
returns text[]
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  -- 旧字体と新字体、全角と半角をそろえた名称
  n text := translate(
    regexp_replace(normalize(name, nfkc), '\s', '', 'g'),
    '稻滿淺圓佛總淨眞德嶋萬祗冰覺巖嚴經廣增藥國禪隨寳',
    '稲満浅円仏総浄真徳島万祇氷覚巌厳経広増薬国禅随宝'
  );
  -- OpenStreetMap の値（jodo_shinshu、Sōtō など）の書き方をそろえたもの
  d text := translate(
    regexp_replace(lower(normalize(coalesce(denomination, ''), nfkc)), '[\s_-]', '', 'g'),
    'ōūôû淨眞', 'ouou浄真'
  );
  found text[];
begin
  if kind = 'shrine' then
    -- 合祀で複数の名を持つ神社（春日稲荷神社など）は、当てはまる系統すべてに入れる
    found := array_remove(array[
      case when n ~ '神明|皇大|皇太(?!子)|天祖|豊受|天照(?!御魂|御[霊靈]|玉)|伊勢(神|大神|宮|社|両|内宮|之宮)'
             or (n ~ '大神宮' and n !~ '(出雲|鹿島|香取|八幡|熊野|春日|住吉)大神宮')
             or (n in ('神宮', '伊勢神宮') and prefecture = '三重県') then 'ise' end,
      case when n ~ '稲荷' then 'inari' end,
      case when n ~ '八幡' or n = '宇佐神宮' then 'hachiman' end,
      -- 弁天・水天・第六天などの「〇天神社」は天神ではない
      case when n ~ '天満|菅原|北野(?!川)'
             or n ~ '(^|[^一二三四五六七八九十貮代弁辨辯財才水風日高回順王降禄録光])天神' then 'tenjin' end,
      case when n ~ '春日' then 'kasuga' end,
      -- 島根の熊野大社（出雲国一宮）は熊野三山とは別の系統
      case when n ~ '熊野' and not (n = '熊野大社' and coalesce(prefecture, '') = '島根県') then 'kumano' end,
      case when n ~ '諏訪|諏方' then 'suwa' end,
      case when n ~ '浅間' then 'sengen' end,
      case when n ~ '住吉' then 'sumiyoshi' end,
      case when n ~ '氷川' then 'hikawa' end,
      case when n ~ '八坂|八阪|祇園|牛頭|素[盞戔盛]|須佐(之|能|乃)?(男|雄)|^元?須賀(神社|社)|八雲(神社|社)'
             or n ~ '(^|[^四明])天王(?![山原])'
             or n ~ '(^|[^玉隠奥浮八])津島(神社|社|天王|本宮|・|$)' then 'gion' end,
      case when n ~ '白山' then 'hakusan' end,
      case when n ~ '日吉|日枝|山王(?!子)' then 'hie' end
    ], null);
    return case when cardinality(found) = 0 then array['other_shrine'] else found end;
  end if;

  if kind = 'temple' then
    -- 主な本山と有名な寺院。同じ名前の寺院が多いので、所在地も合うものだけに付ける
    select t.faiths into found
    from (values
      ('薬師寺', '奈良県', '奈良市西ノ京町', array['hosso']),
      ('興福寺', '奈良県', '奈良市登大路町', array['hosso']),
      ('東大寺', '奈良県', '奈良市雑司町', array['kegon']),
      ('唐招提寺', '奈良県', '奈良市五条町', array['ritsu']),
      ('壬生寺', '京都府', '京都市中京区', array['ritsu']),
      -- 真言律宗は真言宗と律宗の両方に入れる
      ('西大寺', '奈良県', '奈良市西大寺', array['shingon', 'ritsu']),
      ('宝山寺', '奈良県', '生駒市', array['shingon', 'ritsu']),
      ('浄瑠璃寺', '京都府', '木津川市', array['shingon', 'ritsu']),
      ('延暦寺', '滋賀県', '大津市坂本本町', array['tendai']),
      ('園城寺', '滋賀県', '大津市', array['tendai']),
      ('西教寺', '滋賀県', '大津市坂本', array['tendai']),
      ('寛永寺', '東京都', '台東区', array['tendai']),
      ('深大寺', '東京都', '調布市', array['tendai']),
      ('喜多院', '埼玉県', '川越市', array['tendai']),
      ('中尊寺', '岩手県', '西磐井郡平泉町', array['tendai']),
      ('毛越寺', '岩手県', '西磐井郡平泉町', array['tendai']),
      ('立石寺', '山形県', '山形市', array['tendai']),
      ('輪王寺', '栃木県', '日光市', array['tendai']),
      ('三千院', '京都府', '京都市左京区', array['tendai']),
      ('青蓮院', '京都府', '京都市東山区', array['tendai']),
      ('妙法院', '京都府', '京都市東山区', array['tendai']),
      ('曼殊院', '京都府', '京都市左京区', array['tendai']),
      ('金剛峯寺', '和歌山県', '伊都郡高野町', array['shingon']),
      ('根来寺', '和歌山県', '岩出市', array['shingon']),
      ('教王護国寺', '京都府', '京都市南区', array['shingon']),
      ('東寺', '京都府', '京都市南区', array['shingon']),
      ('仁和寺', '京都府', '京都市右京区', array['shingon']),
      ('大覚寺', '京都府', '京都市右京区', array['shingon']),
      ('神護寺', '京都府', '京都市右京区', array['shingon']),
      ('醍醐寺', '京都府', '京都市伏見区', array['shingon']),
      ('泉涌寺', '京都府', '京都市東山区', array['shingon']),
      ('智積院', '京都府', '京都市東山区', array['shingon']),
      ('勧修寺', '京都府', '京都市山科区', array['shingon']),
      ('随心院', '京都府', '京都市山科区', array['shingon']),
      ('長谷寺', '奈良県', '桜井市', array['shingon']),
      ('室生寺', '奈良県', '宇陀市', array['shingon']),
      ('朝護孫子寺', '奈良県', '生駒郡平群町', array['shingon']),
      ('善通寺', '香川県', '善通寺市', array['shingon']),
      ('中山寺', '兵庫県', '宝塚市', array['shingon']),
      ('清澄寺', '兵庫県', '宝塚市', array['shingon']),
      ('新勝寺', '千葉県', '成田市', array['shingon']),
      ('平間寺', '神奈川県', '川崎市川崎区', array['shingon']),
      ('薬王院', '東京都', '八王子市高尾町', array['shingon']),
      ('護国寺', '東京都', '文京区', array['shingon']),
      ('知恩院', '京都府', '京都市東山区', array['jodo']),
      ('百万遍知恩寺', '京都府', '京都市左京区', array['jodo']),
      ('金戒光明寺', '京都府', '京都市左京区', array['jodo']),
      ('清浄華院', '京都府', '京都市上京区', array['jodo']),
      ('禅林寺', '京都府', '京都市左京区', array['jodo']),
      ('増上寺', '東京都', '港区', array['jodo']),
      ('光明寺', '神奈川県', '鎌倉市', array['jodo']),
      ('善導寺', '福岡県', '久留米市', array['jodo']),
      ('本願寺', '京都府', '京都市下京区堀川通', array['jodo_shin']),
      ('東本願寺', '京都府', '京都市下京区', array['jodo_shin']),
      ('仏光寺', '京都府', '京都市下京区', array['jodo_shin']),
      ('興正寺', '京都府', '京都市下京区', array['jodo_shin']),
      ('専修寺', '三重県', '津市', array['jodo_shin']),
      ('建仁寺', '京都府', '京都市東山区', array['rinzai']),
      ('東福寺', '京都府', '京都市東山区', array['rinzai']),
      ('南禅寺', '京都府', '京都市左京区', array['rinzai']),
      ('慈照寺', '京都府', '京都市左京区', array['rinzai']),
      ('妙心寺', '京都府', '京都市右京区', array['rinzai']),
      ('天龍寺', '京都府', '京都市右京区', array['rinzai']),
      ('龍安寺', '京都府', '京都市右京区', array['rinzai']),
      ('相国寺', '京都府', '京都市上京区', array['rinzai']),
      ('大徳寺', '京都府', '京都市北区', array['rinzai']),
      ('鹿苑寺', '京都府', '京都市北区', array['rinzai']),
      ('建長寺', '神奈川県', '鎌倉市', array['rinzai']),
      ('円覚寺', '神奈川県', '鎌倉市', array['rinzai']),
      ('瑞巌寺', '宮城県', '宮城郡松島町', array['rinzai']),
      ('永平寺', '福井県', '吉田郡永平寺町', array['soto']),
      ('総持寺', '神奈川県', '横浜市鶴見区', array['soto']),
      ('妙厳寺', '愛知県', '豊川市', array['soto']),
      ('久遠寺', '山梨県', '南巨摩郡身延町', array['nichiren']),
      ('本門寺', '東京都', '大田区池上', array['nichiren']),
      ('法華経寺', '千葉県', '市川市', array['nichiren']),
      ('誕生寺', '千葉県', '鴨川市', array['nichiren']),
      ('清澄寺', '千葉県', '鴨川市', array['nichiren']),
      ('大石寺', '静岡県', '富士宮市', array['nichiren']),
      ('万福寺', '京都府', '宇治市', array['obaku']),
      ('清浄光寺', '神奈川県', '藤沢市', array['ji']),
      ('大念仏寺', '大阪府', '大阪市平野区', array['yuzu_nembutsu']),
      -- どの宗派にも入らないもの（独立した宗派、特定の宗派に属さない寺院）
      ('浅草寺', '東京都', '台東区', array['other_temple']),     -- 聖観音宗
      ('清水寺', '京都府', '京都市東山区', array['other_temple']), -- 北法相宗
      ('法隆寺', '奈良県', '生駒郡斑鳩町', array['other_temple']), -- 聖徳宗
      ('中宮寺', '奈良県', '生駒郡斑鳩町', array['other_temple']), -- 聖徳宗
      ('四天王寺', '大阪府', '大阪市天王寺区', array['other_temple']), -- 和宗
      ('鞍馬寺', '京都府', '京都市左京区', array['other_temple']), -- 鞍馬弘教
      ('善光寺', '長野県', '長野市', array['other_temple'])      -- 無宗派
    ) as t (name, prefecture, address, faiths)
    -- 「大本山永平寺」「身延山久遠寺」のように、前に山号などが付く名称もある
    where (n = t.name or n ~ ('(山|^池上)' || t.name || '$'))
      and shrine_faiths.prefecture = t.prefecture
      and (
        starts_with(regexp_replace(shrine_faiths.address, '\s', '', 'g'), t.address)
        -- 法人番号データになく OpenStreetMap だけにある寺院には所在地がない。都道府県内でまぎれない名前だけ認める
        or (
          shrine_faiths.address is null
          and t.name in ('総持寺', '清浄光寺', '円覚寺', '平間寺', '毛越寺', '東本願寺')
        )
      )
    limit 1;
    if found is not null then return found; end if;

    found := array_remove(array[
      -- 独立した宗派の名前に「法相宗」「律宗」などが含まれるので、先に除く
      case when d ~ '(^|[^北])法相|hosso|yogacara' or n ~ '(^|[^北])法相宗' then 'hosso' end,
      case when d ~ '華厳|kegon|huayan' or n ~ '華厳宗' then 'kegon' end,
      case when d ~ '律宗|risshu|^ritsu' or n ~ '律宗' then 'ritsu' end,
      case when d ~ '天台|tendai|tiantai' or n ~ '天台(寺門|真盛)?宗' then 'tendai' end,
      case when d ~ '真言|高野山|智山派|豊山派|shingon' or n ~ '真言(律|三宝)?宗' then 'shingon' end,
      case when d ~ '浄土宗|西山.*派|jodoshu|^jodo$' or n ~ '浄土宗' then 'jodo' end,
      case when d ~ '浄土真|真宗|本願寺|大谷派|jodoshin|^shinshu|honganji|hongwanji|otani'
             or n ~ '浄土真宗|^真宗.+(派|別院)' then 'jodo_shin' end,
      case when d ~ '臨済|rinzai|妙心寺派' or n ~ '臨済宗' then 'rinzai' end,
      case when d ~ '曹洞|soto' or n ~ '曹洞宗' then 'soto' end,
      case when d ~ '日蓮|法華宗|nichiren|hokke' or n ~ '日蓮(正)?宗|法華宗' then 'nichiren' end,
      case when d ~ '黄檗|黄蘗|obaku' or n ~ '黄檗宗' then 'obaku' end,
      case when d ~ '^時宗|^ji(shu)?$' or n ~ '^時宗.{3}' then 'ji' end,
      case when d ~ '融通|yuzu' or n ~ '融通念仏宗' then 'yuzu_nembutsu' end
    ], null);
    if cardinality(found) > 0 then return found; end if;
    -- 禅宗・浄土教・密教・大乗とだけあるものは、どの宗派か分からない
    if d in ('', 'zen', '禅', '禅宗', 'pureland', 'vajrayana', 'mahayana', 'buddhist', 'buddhism', '仏教', 'unknown', 'yes')
    then return array['unknown_temple']; end if;
    return array['other_temple'];
  end if;

  return '{}';
end;
$$;

alter table public.shrines
  add column faiths text[] not null
    generated always as (public.shrine_faiths(kind, name, denomination, prefecture, address)) stored;

create index shrines_faiths_idx on public.shrines using gin (faiths);

-- ---------------------------------------------------------------------------
-- 寺社の検索: 系統・宗派でもしぼり込めるようにする（引数が増えるので作り直す。これまでの呼び出し方も使える）
-- ---------------------------------------------------------------------------

drop function public.search_shrines(text[], text, integer);

create function public.search_shrines(
  -- 空の配列なら、語ではしぼり込まない
  terms text[],
  pref text default null,
  max_rows integer default 50,
  faith text default null
)
returns table (
  id uuid,
  name text,
  kind public.shrine_kind,
  prefecture text,
  address text,
  visit_count bigint,
  last_visited_on date
)
language sql
stable
security invoker
set search_path = ''
as $$
  with matched as (
    select s.id, s.name, s.kind, s.prefecture, s.address, s.wikipedia,
           public.normalize_search_text(s.name) as norm_name
    from public.shrines s
    where s.search_text like all (
        -- LIKE で特別な意味を持つ文字はそのままの文字として探す
        coalesce(
          (select array_agg('%' || regexp_replace(t, '([\\%_])', '\\\1', 'g') || '%')
           from unnest(terms) t),
          '{}'
        )::text[]
      )
      and (pref is null or s.prefecture = pref)
      and (faith is null or s.faiths @> array[faith])
  ),
  my_visits as materialized (
    select shrine_id, count(*) as visit_count, max(visited_on) as last_visited_on
    from public.visits
    where user_id = (select auth.uid())
    group by shrine_id
  )
  select m.id, m.name, m.kind, m.prefecture, m.address,
         coalesce(v.visit_count, 0), v.last_visited_on
  from matched m
  left join my_visits v on v.shrine_id = m.id
  -- 名称が一致するもの、参拝したもの、Wikipedia に記事があるもの（有名な寺社）の順に並べる
  order by
    case
      when m.norm_name = any (terms) then 0
      when exists (select 1 from unnest(terms) t where starts_with(m.norm_name, t)) then 1
      when exists (select 1 from unnest(terms) t where strpos(m.norm_name, t) > 0) then 2
      else 3
    end,
    v.visit_count is not null desc,
    m.wikipedia is not null desc,
    m.name,
    m.id
  limit least(greatest(max_rows, 1), 200);
$$;

-- ---------------------------------------------------------------------------
-- 地図: 神社の系統と寺院の宗派で、それぞれしぼり込めるようにする
-- ---------------------------------------------------------------------------

drop function public.map_shrines(
  double precision, double precision, double precision, double precision,
  public.shrine_kind[], text, boolean, integer, boolean, boolean, uuid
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
  only_list uuid default null,
  -- 神社をこの系統だけにする（寺院には影響しない）
  shrine_faith text default null,
  -- 寺院をこの宗派だけにする（神社には影響しない）
  temple_faith text default null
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
           s.faiths, s.osm_ref is not null as from_osm,
           s.id in (select shrine_id from my_visits) as visited,
           s.id in (select shrine_id from my_goshuin) as has_goshuin,
           s.id in (select shrine_id from my_wishlist) as wished
    from public.shrines s
    where s.latitude between south and north
      and s.longitude between west and east
      and (kinds is null or s.kind = any (kinds))
      and (pref is null or s.prefecture = pref)
      and (shrine_faith is null or s.kind <> 'shrine' or s.faiths @> array[shrine_faith])
      and (temple_faith is null or s.kind <> 'temple' or s.faiths @> array[temple_faith])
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

reset statement_timeout;
