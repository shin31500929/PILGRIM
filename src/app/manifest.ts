import type { MetadataRoute } from "next";

/** ホーム画面に追加したとき、アプリとして全画面で開くための設定 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PILGRIM",
    short_name: "PILGRIM",
    description: "御朱印とともに、参拝の軌跡を記録する。",
    lang: "ja",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f5ef",
    theme_color: "#f8f5ef",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
