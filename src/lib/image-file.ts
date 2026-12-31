import { MAX_IMAGE_BYTES } from "@/lib/image-limits";

/** 受け付ける画像の形式と、保存するときの拡張子 */
export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** 送られた画像を確かめて取り出す。送られていなければ null */
export function parseImage(formData: FormData, name: string): { file: File | null; error?: string } {
  const file = formData.get(name);
  if (!(file instanceof File) || file.size === 0) return { file: null };
  if (!IMAGE_TYPES[file.type])
    return { file: null, error: "JPEG・PNG・WebP の画像を選んでください。" };
  if (file.size > MAX_IMAGE_BYTES) return { file: null, error: "写真が大きすぎます。" };
  return { file };
}
