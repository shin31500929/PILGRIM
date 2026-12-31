import { Capacitor } from "@capacitor/core";
import type { CallbackID, GeolocationPlugin } from "@capacitor/geolocation";

export type CurrentLocation = {
  latitude: number;
  longitude: number;
  /** 誤差の半径（m） */
  accuracy: number;
};

/**
 * iPhone アプリでは OS の位置情報を、ブラウザでは Geolocation API を使う。
 * WebView の Geolocation API は http のページでは使えないため、アプリでも必ずこちらを通す。
 * プラグインは読み込むだけで window に触るので、サーバーで読み込まれないようにここで読み込む
 */
async function loadGeolocation(): Promise<{ plugin: GeolocationPlugin }> {
  const { Geolocation } = await import("@capacitor/geolocation");
  // Geolocation は then を含むどの名前の呼び出しにも応じるので、そのまま async 関数から返さない
  return { plugin: Geolocation };
}

function isInsecureBrowser() {
  return !Capacitor.isNativePlatform() && !window.isSecureContext;
}

/** 位置情報がすでに許可されているか（確認のダイアログは出さない） */
export async function isLocationGranted() {
  if (isInsecureBrowser()) return false;
  try {
    const { plugin } = await loadGeolocation();
    return (await plugin.checkPermissions()).location === "granted";
  } catch {
    return false;
  }
}

function errorMessage(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case 1: // ブラウザ
    case "OS-PLUG-GLOC-0003":
    case "OS-PLUG-GLOC-0008":
      return "位置情報の利用が許可されていません。端末の設定で PILGRIM（ブラウザの場合はブラウザ）の位置情報を許可してください。";
    case "OS-PLUG-GLOC-0007":
      return "端末の位置情報サービスがオフになっています。設定でオンにしてください。";
    case "UNIMPLEMENTED":
      return "このアプリは現在地に対応していない古い版です。アプリを入れ直してください。";
    default:
      return "現在地を取得できませんでした。";
  }
}

/** 現在地を取得し続ける。返り値の関数を呼ぶと止まる */
export function watchCurrentLocation(
  onChange: (location: CurrentLocation) => void,
  onError: (message: string) => void,
) {
  if (isInsecureBrowser()) {
    onError("ブラウザでは、https で開いたときだけ現在地を表示できます。");
    return () => {};
  }

  let stopped = false;
  const watching: Promise<{ plugin: GeolocationPlugin; id: CallbackID } | null> = loadGeolocation()
    .then(async ({ plugin }) => {
      const id = await plugin.watchPosition(
        { enableHighAccuracy: true, timeout: 15_000 },
        (position, error) => {
          if (stopped) return;
          if (position) onChange(position.coords);
          else onError(errorMessage(error));
        },
      );
      return { plugin, id };
    })
    .catch((error) => {
      if (!stopped) onError(errorMessage(error));
      return null;
    });

  return () => {
    stopped = true;
    watching.then((w) => w?.plugin.clearWatch({ id: w.id })).catch(() => {});
  };
}
