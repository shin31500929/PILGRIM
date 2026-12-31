import Link from "next/link";
import { GoshuinGrid } from "./goshuin/goshuin-grid";
import { ToriiIcon } from "@/components/icons";
import { SeasonalScenery } from "@/components/seasonal-scenery";
import { ShrineRow } from "@/components/shrine-row";
import { ButtonLink, EmptyState, SectionHeader, StatCard } from "@/components/ui";
import { formatDateDots } from "@/lib/format";
import { signedImageUrls } from "@/lib/goshuin";
import { sceneAt } from "@/lib/scene";
import { getStats, statItems } from "@/lib/stats";
import { requireUser } from "@/lib/supabase/server";

export default async function HomePage() {
  const { supabase } = await requireUser();
  const [stats, visits, goshuin] = await Promise.all([
    getStats(supabase),
    supabase
      .from("visits")
      .select(
        "id, visited_on, shrine:shrines!inner(id, name, kind, prefecture), goshuin(thumbnail_path)",
      )
      .order("visited_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(3),
    supabase
      .from("goshuin")
      .select("id, received_on, thumbnail_path, shrine:shrines!inner(name)")
      .order("received_on", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(4),
  ]);
  if (visits.error || goshuin.error) throw new Error("記録を読み込めませんでした。");

  const urls = await signedImageUrls(supabase, [
    ...new Set([
      ...visits.data.flatMap((v) => v.goshuin.slice(0, 1).map((g) => g.thumbnail_path)),
      ...goshuin.data.map((g) => g.thumbnail_path),
    ]),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <div className="relative -mx-4 -mt-6 h-64 overflow-hidden sm:mx-0 sm:mt-0 sm:rounded-xl">
          <SeasonalScenery initialScene={sceneAt(new Date())} />
          <div className="relative px-6 pt-6 text-white">
            <p className="flex items-center gap-2 font-serif text-sm font-semibold tracking-[0.2em]">
              <ToriiIcon className="size-5" />
              PILGRIM
            </p>
            <h1 className="mt-6 font-serif text-2xl leading-relaxed font-semibold">
              ようこそ、
              <br />
              巡礼の旅へ
            </h1>
            <p className="mt-2 text-sm">参拝の記録を、コレクションに。</p>
          </div>
        </div>
        <div className="relative mx-2 -mt-10 sm:mx-6">
          <StatCard items={statItems(stats)} />
        </div>
      </div>

      <section className="space-y-3">
        <SectionHeader title="最近の参拝" href={visits.data.length > 0 ? "/visits" : undefined} />
        {visits.data.length === 0 ? (
          <EmptyState>
            <p className="mb-4">まだ参拝記録がありません。</p>
            <ButtonLink href="/visits/new">参拝を記録する</ButtonLink>
          </EmptyState>
        ) : (
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl bg-white shadow-sm">
            {visits.data.map((v) => (
              <li key={v.id}>
                <ShrineRow
                  href={`/shrines/${v.shrine.id}`}
                  shrine={v.shrine}
                  imageUrl={v.goshuin[0] && urls.get(v.goshuin[0].thumbnail_path)}
                  detail={[v.shrine.prefecture, formatDateDots(v.visited_on)]
                    .filter(Boolean)
                    .join("・")}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {goshuin.data.length > 0 && (
        <section className="space-y-3">
          <SectionHeader title="最近の御朱印" href="/goshuin" />
          <GoshuinGrid
            items={goshuin.data.map((g) => ({
              id: g.id,
              received_on: g.received_on,
              shrineName: g.shrine.name,
              thumbnailUrl: urls.get(g.thumbnail_path),
            }))}
          />
        </section>
      )}

      <Link
        href="/map"
        className="block rounded-xl bg-white px-4 py-4 text-center font-medium text-vermilion shadow-sm hover:bg-stone-50"
      >
        参拝マップを見る
      </Link>
    </div>
  );
}
