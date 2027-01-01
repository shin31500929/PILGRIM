import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BookmarkIcon, PinIcon, TempleIcon, ToriiIcon } from "@/components/icons";
import { Scenery } from "@/components/scenery";
import { ButtonLink, PageHeader, SectionHeader } from "@/components/ui";
import type { PREFECTURES } from "@/lib/format";
import { ShrineSearch } from "./shrine-search";

export const metadata: Metadata = { title: "探す" };

const FEATURED: {
  prefecture: (typeof PREFECTURES)[number];
  palette: "mist" | "forest" | "dusk" | "dawn";
}[] = [
  { prefecture: "東京都", palette: "dawn" },
  { prefecture: "京都府", palette: "dusk" },
  { prefecture: "奈良県", palette: "forest" },
  { prefecture: "神奈川県", palette: "dawn" },
  { prefecture: "三重県", palette: "forest" },
  { prefecture: "島根県", palette: "dusk" },
];

export default async function ShrinesPage({ searchParams }: PageProps<"/shrines">) {
  const { q, pref, faith } = await searchParams;
  return (
    <>
      <PageHeader
        title="探す"
        actions={
          <ButtonLink href="/shrines/new" variant="secondary">
            ＋ 寺社を登録
          </ButtonLink>
        }
      />
      <ShrineSearch
        q={typeof q === "string" ? q : ""}
        prefecture={typeof pref === "string" ? pref : ""}
        faith={typeof faith === "string" ? faith : ""}
        action="/shrines"
        linkTo={(id) => `/shrines/${id}`}
      >
        <nav aria-label="寺社の探し方" className="grid grid-cols-4 gap-2 sm:gap-3">
          <Tile
            href="/map?kind=shrine"
            label="神社"
            icon={<ToriiIcon className="size-8 text-vermilion" />}
          />
          <Tile href="/map?kind=temple" label="寺院" icon={<TempleIcon className="size-8" />} />
          <Tile href="/map" label="地図" icon={<PinIcon className="size-8" />} />
          <Tile
            href="/wishlist"
            label="行きたい"
            icon={<BookmarkIcon className="size-8 text-wish" />}
          />
        </nav>
        <section className="space-y-3">
          <SectionHeader title="都道府県から探す" href="/prefectures" />
          <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
            {FEATURED.map(({ prefecture, palette }) => (
              <li key={prefecture} className="shrink-0">
                <Link
                  href={`/map?pref=${encodeURIComponent(prefecture)}`}
                  className="relative block h-32 w-28 overflow-hidden rounded-xl shadow-sm hover:ring-2 hover:ring-vermilion/40"
                >
                  <Scenery palette={palette} withTorii={false} className="size-full" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 to-transparent px-2 pt-6 pb-2 text-center font-serif text-sm font-semibold text-white">
                    {prefecture}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </ShrineSearch>
    </>
  );
}

function Tile({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-2 rounded-xl bg-stone-100 py-4 text-sm font-medium text-stone-900 hover:bg-stone-200"
    >
      {icon}
      {label}
    </Link>
  );
}
