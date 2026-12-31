import "server-only";
import { PREFECTURES } from "@/lib/format";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** 参拝数・御朱印の数と、参拝または御朱印の記録がある都道府県 */
export async function getStats(supabase: Supabase) {
  const [visits, goshuin] = await Promise.all([
    supabase.from("visits").select("shrine:shrines!inner(prefecture)", { count: "exact" }),
    supabase.from("goshuin").select("shrine:shrines!inner(prefecture)", { count: "exact" }),
  ]);
  if (visits.error || goshuin.error) throw new Error("記録を読み込めませんでした。");

  const recorded = new Set([...visits.data, ...goshuin.data].map((r) => r.shrine.prefecture));
  return {
    visitCount: visits.count ?? visits.data.length,
    goshuinCount: goshuin.count ?? goshuin.data.length,
    prefectures: PREFECTURES.filter((p) => recorded.has(p)),
  };
}

type Stats = Awaited<ReturnType<typeof getStats>>;

/** StatCard に渡す並び */
export function statItems(stats: Stats) {
  return [
    { label: "参拝数", value: stats.visitCount, href: "/visits" },
    { label: "御朱印", value: stats.goshuinCount, href: "/goshuin" },
    { label: "都道府県", value: stats.prefectures.length, href: "/prefectures" },
  ];
}
