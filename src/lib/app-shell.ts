/**
 * iPhone アプリ（ios/）の中で開いているかどうか。アプリは capacitor.config.ts の設定で
 * User-Agent の末尾にこの名前を付ける。
 */
export function isPilgrimApp(userAgent: string | null) {
  return userAgent?.includes("PilgrimApp") ?? false;
}

/** Google ログインのあとアプリに戻るための URL。スキームはアプリの bundle id と同じ */
export const APP_CALLBACK_URL = "com.shin31500929.pilgrim://auth/callback";
