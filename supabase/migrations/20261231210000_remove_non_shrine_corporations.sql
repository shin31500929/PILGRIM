-- 寺社マスタから、寺社ではない法人（土地開発公社・報徳社・修道院など）を取り除く
--
-- 名称の終わりが「社」「院」「堂」などのため、寺社として取り込まれていた法人を消す。
-- 条件は scripts/shrine-data/lib.mjs の isNotShrineOrTemple と同じ（次回の取り込みからは入らない）。
--
-- 次の行は消さずに残す:
-- - 誰かの参拝記録・御朱印・メモなどが紐づいている行
-- - ユーザーが自分で追加した寺社
-- - OpenStreetMap で神社・寺院として登録されている場所と一致した行

do $$
declare
  ref record;
  unreferenced text := '';
  removed bigint;
begin
  -- shrines を参照しているテーブルをすべて調べる。参拝記録などは寺社と一緒に消える設定
  -- （on delete cascade）なので、後から増えたテーブルも含めて、参照があれば消さない
  for ref in
    select c.conrelid::regclass as tbl, a.attname as col
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.shrines'::regclass
  loop
    unreferenced := unreferenced
      || format(' and not exists (select 1 from %s r where r.%I = s.id)', ref.tbl, ref.col);
  end loop;

  execute $sql$
    delete from public.shrines s
    where s.source = 'dataset'
      and s.corporate_number is not null
      and s.osm_ref is null
      and s.name ~ (
        '(土地開発|住宅供給|道路)公社$'
        || '|報[徳德](社|遠譲社.*|白岩社|小野社|気賀社)$'
        || '|赤十字社$'
        || '|共同救護社$'
        || '|カトリック|トラピスト|トラピスチヌ|シトー会|聖体奉仕会|基督教'
        || '|イスラム'
        || '|^自然社(.+教堂)?$'
      )
  $sql$ || unreferenced;
  get diagnostics removed = row_count;
  raise notice '寺社ではない法人を % 件取り除きました', removed;
end;
$$;
