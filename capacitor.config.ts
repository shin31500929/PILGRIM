import type { CapacitorConfig } from "@capacitor/cli";

// iPhone アプリは、この URL で動いている PILGRIM を表示する（npx cap sync ios のときに書き込まれる）
const url = process.env.PILGRIM_APP_URL;
if (!url) {
  throw new Error("PILGRIM_APP_URL を指定してください（例：http://<Mac の名前>.local:3000）。");
}

const config: CapacitorConfig = {
  appId: "com.shin31500929.pilgrim",
  appName: "PILGRIM",
  webDir: "capacitor-web",
  backgroundColor: "#f8f5ef",
  // つながらないときは capacitor-web の案内を表示する
  server: { url, errorPath: "index.html" },
  // サーバー側でアプリからのアクセスを見分ける（src/lib/app-shell.ts）
  ios: { contentInset: "never", appendUserAgent: "PilgrimApp" },
};

export default config;
