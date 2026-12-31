import "server-only";
import { MAX_IMAGE_BYTES } from "@/lib/image-limits";
import type { createClient } from "@/lib/supabase/server";

export type Supabase = Awaited<ReturnType<typeof createClient>>;

/** 一時URLの有効期間（秒） */
const SIGNED_URL_TTL = 60 * 60;

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** 送られた画像を確かめて取り出す。送られていなければ null */
export function parseImage(
  formData: FormData,
  name: string,
): { file: File | null; error?: string } {
  const value = formData.get(name);
  if (!(value instanceof File) || value.size === 0) return { file: null };
  if (!IMAGE_TYPES[value.type])
    return { file: null, error: "JPEG・PNG・WebP の画像を選んでください。" };
  if (value.size > MAX_IMAGE_BYTES) return { file: null, error: "写真が大きすぎます。" };
  return { file: value };
}

/** 画像の幅・高さ。正しくなければ null */
export function parsePixels(value: FormDataEntryValue | null): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n < 100_000 ? n : null;
}

/** 保存場所の一覧から一時URLを発行する。発行できなかったものは含まれない。 */
export async function signedUrls(
  supabase: Supabase,
  bucket: string,
  paths: string[],
): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (paths.length === 0) return urls;
  const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, SIGNED_URL_TTL);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl && !item.error) urls.set(item.path, item.signedUrl);
  }
  return urls;
}

/** `<basePath><suffix>.jpg` として保存し、保存場所を渡した順に返す。1つでも失敗したら全部消して null */
export async function uploadFiles(
  supabase: Supabase,
  bucket: string,
  basePath: string,
  files: { suffix: string; file: File }[],
): Promise<string[] | null> {
  const storage = supabase.storage.from(bucket);
  const paths = files.map(({ suffix, file }) => `${basePath}${suffix}.${IMAGE_TYPES[file.type]}`);
  const uploaded = await Promise.all(
    files.map(({ file }, i) => storage.upload(paths[i], file, { contentType: file.type })),
  );
  if (uploaded.some((r) => r.error)) {
    console.error(
      `写真をアップロードできませんでした（${bucket}）`,
      uploaded.map((r) => r.error),
    );
    await removeFiles(supabase, bucket, paths);
    return null;
  }
  return paths;
}

/** 写真ファイルを削除する（失敗してもデータの削除は続ける） */
export async function removeFiles(supabase: Supabase, bucket: string, paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(bucket).remove(paths);
  if (error) console.error(`写真を削除できませんでした（${bucket}）`, error);
}
