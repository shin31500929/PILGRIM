import "server-only";
import type { Photo } from "@/components/photo-strip";
import { type Supabase, removeFiles, signedUrls, uploadFiles } from "@/lib/storage";

/** 参拝の写真を保存する非公開バケット */
const VISIT_PHOTOS_BUCKET = "visit-photos";

type StoredPhoto = { image_path: string; thumbnail_path: string };

export function uploadVisitPhoto(
  supabase: Supabase,
  userId: string,
  visitId: string,
  image: File,
  thumbnail: File,
) {
  return uploadFiles(supabase, VISIT_PHOTOS_BUCKET, `${userId}/${visitId}/${crypto.randomUUID()}`, [
    { suffix: "", file: image },
    { suffix: "_thumb", file: thumbnail },
  ]);
}

export function removeVisitPhotoFiles(supabase: Supabase, photos: StoredPhoto[]) {
  return removeFiles(
    supabase,
    VISIT_PHOTOS_BUCKET,
    photos.flatMap((p) => [p.image_path, p.thumbnail_path]),
  );
}

/** 参拝記録ごとの写真を、表示用の一時URLを付けて返す */
export async function photosByVisit(
  supabase: Supabase,
  visits: { id: string; visit_photos: (StoredPhoto & { id: string })[] }[],
): Promise<Map<string, Photo[]>> {
  const urls = await signedUrls(
    supabase,
    VISIT_PHOTOS_BUCKET,
    visits.flatMap((v) => v.visit_photos.flatMap((p) => [p.image_path, p.thumbnail_path])),
  );
  return new Map(
    visits.map((v) => [
      v.id,
      v.visit_photos.map((p) => ({
        id: p.id,
        url: urls.get(p.image_path),
        thumbnailUrl: urls.get(p.thumbnail_path),
      })),
    ]),
  );
}
