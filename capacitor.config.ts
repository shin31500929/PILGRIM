import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.shin31500929.pilgrim",
  appName: "PILGRIM",
  // npm run build:app で作る画面一式。アプリの中に入れるので、サーバーは要らない
  webDir: "dist-app",
  backgroundColor: "#f8f5ef",
  ios: { contentInset: "never", appendUserAgent: "PilgrimApp" },
};

export default config;
