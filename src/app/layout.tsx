import type { Metadata, Viewport } from "next";
import { Noto_Sans_JP, Noto_Serif_JP } from "next/font/google";
import { MARK_APP_SCRIPT } from "@/lib/app-shell";
import "./globals.css";

const notoSansJp = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const notoSerifJp = Noto_Serif_JP({
  variable: "--font-noto-serif-jp",
  subsets: ["latin"],
  weight: ["500", "600"],
});

export const metadata: Metadata = {
  title: {
    default: "PILGRIM",
    template: "%s | PILGRIM",
  },
  description: "御朱印とともに、参拝の軌跡を記録する。",
  appleWebApp: { capable: true, title: "PILGRIM", statusBarStyle: "default" },
  // 日付や番地が電話番号のリンクになるのを防ぐ
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f8f5ef",
  // ホーム画面から開いたとき、下部のタブ列をホームバーの後ろまで伸ばす（余白は safe-area-inset で取る）
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // 翻訳拡張機能や MARK_APP_SCRIPT が <html> にクラスや属性を足しても警告を出さない（この要素の属性だけが対象）
    <html
      lang="ja"
      className={`${notoSansJp.variable} ${notoSerifJp.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: MARK_APP_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
