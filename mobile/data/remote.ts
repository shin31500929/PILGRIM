import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";

const { url, key } = getSupabaseEnv();
export const AUTH_STORAGE_KEY = "pilgrim-auth";

/** クラウドの Supabase。画面からは直接使わず、ログインと同期（sync.ts）だけが使う */
export const remote = createClient<Database>(url, key, {
  auth: { flowType: "pkce", detectSessionInUrl: false, storageKey: AUTH_STORAGE_KEY },
});

/** 通信できない・混み合っているなど、あとで送り直せば成功しうる失敗 */
export class TemporaryError extends Error {}
/** 送り直しても成功しない失敗 */
export class RejectedError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** ログイン中のトークン。期限が切れて入り直しが必要なら null */
export async function accessToken(userId: string): Promise<string | null> {
  const { data, error } = await remote.auth.getSession();
  if (data.session) return data.session.user.id === userId ? data.session.access_token : null;
  if (error && (error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500))
    throw new TemporaryError(error.message);
  return null;
}

/** 失敗したら TemporaryError か RejectedError を投げる */
export async function check(response: Response) {
  if (response.ok) return response;
  const text = await response.text();
  let message = text;
  try {
    message = JSON.parse(text).message ?? text;
  } catch {
    // JSON でなければそのまま使う
  }
  const { status } = response;
  if (status === 401 || status === 408 || status === 429 || status >= 500)
    throw new TemporaryError(message);
  throw new RejectedError(message, status);
}

export async function restFetch(userId: string, path: string, init: RequestInit = {}) {
  const token = await accessToken(userId);
  if (!token) throw new TemporaryError("ログインが必要です。");
  let response: Response;
  try {
    response = await fetch(`${url}/rest/v1/${path}`, {
      signal: AbortSignal.timeout(30_000),
      ...init,
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
  } catch (error) {
    throw new TemporaryError(String(error));
  }
  return check(response);
}
