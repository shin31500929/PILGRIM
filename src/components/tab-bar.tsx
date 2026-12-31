"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LineIcon } from "./icons";

const TABS: { href: string; label: string; icon: ReactNode }[] = [
  {
    href: "/",
    label: "ホーム",
    icon: <path d="m3.5 11 8.5-7 8.5 7M6 9.5V20h4.5v-5.5h3V20H18V9.5" />,
  },
  {
    href: "/shrines",
    label: "探す",
    icon: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m15.5 15.5 5 5" />
      </>
    ),
  },
  {
    href: "/visits/new",
    label: "記録",
    icon: (
      <>
        <rect x="4" y="5" width="16" height="16" rx="2" />
        <path d="M8 3v4M16 3v4M9 13.5l2.2 2.2 4.3-4.4" />
      </>
    ),
  },
  {
    href: "/goshuin",
    label: "コレクション",
    icon: (
      <path d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2Zm0 0v14" />
    ),
  },
  {
    href: "/me",
    label: "マイページ",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6" />
      </>
    ),
  },
];

/** 今の画面が属するタブ */
function currentTab(pathname: string) {
  if (pathname === "/") return "/";
  if (/^\/visits\/new$|^\/shrines\/[^/]+\/visits\/new$/.test(pathname)) return "/visits/new";
  if (/^\/(visits|goshuin)(\/|$)|^\/shrines\/[^/]+\/goshuin(\/|$)/.test(pathname))
    return "/goshuin";
  if (/^\/(shrines|map|wishlist|lists)(\/|$)/.test(pathname)) return "/shrines";
  if (/^\/(me|prefectures)(\/|$)/.test(pathname)) return "/me";
}

/** 画面下部に固定したタブ列 */
export function TabBar() {
  const current = currentTab(usePathname());

  return (
    <nav
      aria-label="メインメニュー"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
    >
      <ul className="mx-auto flex max-w-4xl">
        {TABS.map(({ href, label, icon }) => {
          const active = href === current;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                // 詳細や編集の画面では、タブの中にいるがそのページ自身ではない
                aria-current={active ? "true" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-vermilion ${
                  active
                    ? "font-bold text-vermilion"
                    : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                }`}
              >
                <LineIcon strokeWidth={active ? 2.2 : 1.6}>{icon}</LineIcon>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
