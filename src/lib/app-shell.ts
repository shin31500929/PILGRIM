const APP_USER_AGENT = "PilgrimApp";

/**
 * iPhone アプリ（ios/）の中で開いているかどうか。アプリは capacitor.config.ts の設定で
 * User-Agent の末尾にこの名前を付ける。
 */
export function isPilgrimApp(userAgent: string | null) {
  return userAgent?.includes(APP_USER_AGENT) ?? false;
}

/** アプリの中だけ <html> に data-pilgrim-app を付ける。アプリ専用の見た目や動き（globals.css）に使う */
export const MARK_APP_SCRIPT = `if (navigator.userAgent.includes("${APP_USER_AGENT}")) document.documentElement.dataset.pilgrimApp = "";`;

/** Google ログインのあとアプリに戻るための URL。スキームはアプリの bundle id と同じ */
export const APP_CALLBACK_URL = "com.shin31500929.pilgrim://auth/callback";
