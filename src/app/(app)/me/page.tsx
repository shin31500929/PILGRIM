import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { Avatar } from "@/components/avatar";
import { BookmarkIcon, ChevronIcon, PinIcon, ToriiIcon } from "@/components/icons";
import { ButtonLink, PageHeader, StatCard, buttonClass } from "@/components/ui";
import { PREFECTURES } from "@/lib/format";
import { getProfile } from "@/lib/profile";
import { getStats, statItems } from "@/lib/stats";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "マイページ" };

export default async function MyPage() {
  const { supabase, user } = await requireUser();
  const [stats, profile, wishlist] = await Promise.all([
    getStats(supabase),
    getProfile(supabase, user),
    supabase.from("wishlist").select("shrine_id", { count: "exact", head: true }),
  ]);
  const since = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(user.created_at));

  return (
    <>
      <PageHeader title="マイページ" />
      <div className="space-y-6">
        <div className="text-center">
          <Avatar url={profile.avatarUrl} className="mx-auto size-20" />
          {profile.name && (
            <p className="mt-3 text-lg font-medium break-words text-stone-900">{profile.name}</p>
          )}
          <p
            className={
              profile.name
                ? "mt-1 text-sm break-all text-stone-500"
                : "mt-3 font-medium break-all text-stone-900"
            }
          >
            {user.email}
          </p>
          <p className="mt-1 text-sm text-stone-500">{since}から利用</p>
          <ButtonLink href="/me/edit" variant="secondary" className="mt-4">
            プロフィールを編集
          </ButtonLink>
        </div>

        <StatCard items={statItems(stats)} />

        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl bg-white shadow-sm">
          <MenuItem href="/map" icon={<PinIcon />} label="参拝マップ" />
          <MenuItem
            href="/wishlist"
            icon={<BookmarkIcon />}
            label="行きたい"
            aside={wishlist.count ? `${wishlist.count.toLocaleString()} 件` : undefined}
          />
          <MenuItem
            href="/prefectures"
            icon={<ToriiIcon />}
            label="都道府県コレクション"
            aside={`${stats.prefectures.length} / ${PREFECTURES.length}`}
          />
        </ul>

        <form action={signOut} className="text-center">
          <button type="submit" className={buttonClass("secondary")}>
            ログアウト
          </button>
        </form>
      </div>
    </>
  );
}

function MenuItem({
  href,
  icon,
  label,
  aside,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  aside?: string;
}) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 px-4 py-4 hover:bg-stone-50">
        <span className="text-stone-700">{icon}</span>
        <span className="flex-1 text-stone-900">{label}</span>
        {aside && <span className="text-sm text-stone-500">{aside}</span>}
        <ChevronIcon className="size-5 text-stone-400" />
      </Link>
    </li>
  );
}
