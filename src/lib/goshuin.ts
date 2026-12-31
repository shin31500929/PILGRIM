import "server-only";
import { parseImage } from "@/lib/image-file";
import {
  type Supabase,
  parsePixels,
  removeFiles,
  signedUrls,
  uploadFiles,
} from "@/lib/storage";

/** 御朱印の写真を保存する非公開バケット */
export const GOSHUIN_BUCKET = "goshuin";

/** 保存場所の一覧から一時URLを発行する。発行できなかったものは含まれない。 */
export function signedImageUrls(supabase: Supabase, paths: string[]) {
  return signedUrls(supabase, GOSHUIN_BUCKET, paths);
}

/** 1件の御朱印が使っているファイルの保存場所 */
export function goshuinPaths(goshuin: {
  image_path: string;
  thumbnail_path: string;
  original_path: string | null;
}): string[] {
  return [goshuin.image_path, goshuin.thumbnail_path, goshuin.original_path].filter(
    (path) => path !== null,
  );
}

export function uploadImages(
  supabase: Supabase,
  basePath: string,
  files: { suffix: string; file: File }[],
) {
  return uploadFiles(supabase, GOSHUIN_BUCKET, basePath, files);
}

/** 写真ファイルを削除する（失敗してもデータの削除は続ける） */
export function removeImages(supabase: Supabase, paths: string[]) {
  return removeFiles(supabase, GOSHUIN_BUCKET, paths);
}

/** 保存する画像・サムネイル・元の写真（切り抜いたときだけ） */
export function parseGoshuinImages(formData: FormData) {
  const image = parseImage(formData, "image");
  const thumbnail = parseImage(formData, "thumbnail");
  const original = parseImage(formData, "original");
  return {
    image: image.file,
    thumbnail: thumbnail.file,
    original: original.file,
    width: parsePixels(formData.get("image_width")),
    height: parsePixels(formData.get("image_height")),
    error: image.error ?? thumbnail.error ?? original.error,
  };
}

/** 新しい御朱印の写真を保存し、テーブルに入れる列の値を返す。保存できなければ null */
export async function uploadNewGoshuin(
  supabase: Supabase,
  userId: string,
  images: ReturnType<typeof parseGoshuinImages> & { image: File; thumbnail: File },
) {
  const id = crypto.randomUUID();
  const { image, thumbnail, original, width, height } = images;
  const paths = await uploadImages(supabase, `${userId}/${id}`, [
    { suffix: "", file: image },
    { suffix: "_thumb", file: thumbnail },
    ...(original ? [{ suffix: "_original", file: original }] : []),
  ]);
  if (!paths) return null;
  const [image_path, thumbnail_path, original_path = null] = paths;
  return {
    id,
    image_path,
    thumbnail_path,
    original_path,
    image_width: width,
    image_height: height,
  };
}
