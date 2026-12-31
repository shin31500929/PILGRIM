-- 参拝の写真（境内など）
-- 写真は非公開バケット visit-photos の「<user_id>/<visit_id>/」に保存し、
-- このテーブルには保存場所を記録する。参拝記録を消すと写真の記録も消える（ファイルはアプリが消す）

create table public.visit_photos (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  visit_id         uuid not null references public.visits (id) on delete cascade,
  image_path       text not null unique,
  thumbnail_path   text not null unique,
  image_width      integer check (image_width > 0),
  image_height     integer check (image_height > 0),
  created_at       timestamptz not null default now(),
  -- 写真は本人のフォルダにしか置けない
  constraint visit_photos_image_in_user_folder check (
    split_part(image_path, '/', 1) = user_id::text
    and split_part(thumbnail_path, '/', 1) = user_id::text
  )
);

create index visit_photos_visit_id_idx on public.visit_photos (visit_id, created_at);
create index visit_photos_user_id_idx on public.visit_photos (user_id);

alter table public.visit_photos enable row level security;

create policy "visit_photos: owner can select" on public.visit_photos
  for select to authenticated using (user_id = (select auth.uid()));
-- 自分の参拝記録にだけ付けられる
create policy "visit_photos: owner can insert" on public.visit_photos
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.visits v
      where v.id = visit_id and v.user_id = (select auth.uid())
    )
  );
create policy "visit_photos: owner can delete" on public.visit_photos
  for delete to authenticated using (user_id = (select auth.uid()));

-- 写真用の非公開バケット（1ファイル5MBまで、画像のみ）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit-photos', 'visit-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- バケット内では自分のフォルダ（先頭がユーザーID）だけを読み書きできる
create policy "visit photos: owner can select" on storage.objects
  for select to authenticated using (
    bucket_id = 'visit-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "visit photos: owner can insert" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'visit-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "visit photos: owner can delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'visit-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
