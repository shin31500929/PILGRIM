import type { Metadata } from "next";
import Link from "next/link";
import { ToriiIcon } from "@/components/icons";
import { PageHeader } from "@/components/ui";
import { PREFECTURES } from "@/lib/format";
import { getStats } from "@/lib/stats";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "都道府県コレクション" };

export default async function PrefecturesPage() {
  const { supabase } = await requireUser();
  const { prefectures } = await getStats(supabase);
  const collected = new Set<string>(prefectures);

  return (
    <>
      <PageHeader title="都道府県コレクション" backHref="/me" backLabel="マイページへ戻る" />
      <p className="text-center font-serif text-stone-500">
        <span className="text-4xl font-semibold text-stone-900">{collected.size}</span>
        <span className="ml-2 text-lg">/ {PREFECTURES.length}</span>
      </p>
      <div aria-hidden className="mt-4 h-2 overflow-hidden rounded-full bg-stone-300">
        <div
          className="h-full rounded-full bg-vermilion"
          style={{ width: `${(collected.size / PREFECTURES.length) * 100}%` }}
        />
      </div>
      <p className="mt-4 text-sm text-stone-600">
        参拝か御朱印の記録がある都道府県に色が付きます。選ぶと、その都道府県の寺社を地図で見られます。
      </p>
      <ul className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-3 md:grid-cols-8">
        {PREFECTURES.map((p) => {
          const done = collected.has(p);
          return (
            <li key={p}>
              <Link
                href={`/map?pref=${encodeURIComponent(p)}`}
                className={`flex flex-col items-center gap-1.5 rounded-lg py-3 text-xs hover:ring-2 hover:ring-vermilion/40 ${
                  done ? "bg-vermilion/10 font-bold text-stone-900" : "bg-stone-100 text-stone-500"
                }`}
              >
                <ToriiIcon className={`size-7 ${done ? "text-vermilion" : "text-stone-400"}`} />
                {p === "北海道" ? p : p.slice(0, -1)}
                {done && <span className="sr-only">（記録あり）</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
