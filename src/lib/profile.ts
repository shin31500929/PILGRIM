import "server-only";
import type { User } from "@supabase/supabase-js";
import { signedImageUrls } from "@/lib/goshuin";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const MAX_NAME_LENGTH = 30;

/**
 * 自分で決めたユーザー名とプロフィール画像は、Supabase Auth の user_metadata に保存する。
 * Google でログインするたびに name や avatar_url などは上書きされるので、別のキーを使う。
 */
export type ProfileMetadata = {
  display_name: string | null;
  /** バケット goshuin の中の保存場所 */
  avatar_path: string | null;
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/** 自分で設定したプロフィール画像の保存場所。本人の avatar 以外のファイルは無視する */
export function avatarPath(user: User): string | null {
  const path = text(user.user_metadata.avatar_path);
  return path?.startsWith(`${user.id}/avatar_`) ? path : null;
}

/** 表示する名前と画像。自分で設定していなければ Google アカウントのものを使う */
export async function getProfile(supabase: Supabase, user: User) {
  const meta = user.user_metadata;
  const path = avatarPath(user);
  const googleAvatarUrl = text(meta.avatar_url);
  const customUrl = path && (await signedImageUrls(supabase, [path])).get(path);
  return {
    name: text(meta.display_name) ?? text(meta.full_name) ?? text(meta.name),
    avatarUrl: customUrl ?? googleAvatarUrl,
    /** 自分で設定した画像を外したときに表示する画像 */
    defaultAvatarUrl: googleAvatarUrl,
    hasCustomAvatar: path !== null,
  };
}
