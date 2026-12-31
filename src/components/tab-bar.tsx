"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const TABS: { href: string; label: string; icon: ReactNode }[] = [
  {
    href: "/map",
    label: "地図",
    icon: (
      <>
        <path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21Z" />
        <circle cx="12" cy="9.5" r="2.5" />
      </>
    ),
  },
  {
    href: "/shrines",
    label: "寺社",
    icon: <path d="M3 5c6 1.5 12 1.5 18 0M5 10h14M7.5 6v15M16.5 6v15M12 6v4" />,
  },
  {
    href: "/visits",
    label: "参拝記録",
    icon: (
      <>
        <rect x="4" y="5" width="16" height="16" rx="2" />
        <path d="M4 10h16M8 3v4M16 3v4M9 15.5l2 2 4-4" />
      </>
    ),
  },
  {
    href: "/goshuin",
    label: "御朱印",
    icon: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="1.5" />
        <rect x="9" y="9" width="6" height="6" rx="0.5" />
      </>
    ),
  },
];

/** 今の画面が属するタブ。寺社ごとの御朱印の追加は「御朱印」に含める */
function currentTab(pathname: string) {
  if (/^\/shrines\/[^/]+\/goshuin(\/|$)/.test(pathname)) return "/goshuin";
  return TABS.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`))?.href;
}

/** 画面下部に固定したタブ列 */
export function TabBar() {
  const current = currentTab(usePathname());

  return (
    <nav
      aria-label="メインメニュー"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)]"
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
                className={`flex h-16 flex-col items-center justify-center gap-1 border-t-[3px] text-xs focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-vermilion ${
                  active
                    ? "border-vermilion bg-vermilion/10 font-bold text-vermilion-dark"
                    : "border-transparent text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden
                  className="size-6 fill-none stroke-current"
                  strokeWidth={active ? 2.2 : 1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {icon}
                </svg>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
