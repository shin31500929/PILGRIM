import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { PREFECTURES } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { ShrineMap } from "./shrine-map";

export const metadata: Metadata = { title: "参拝マップ" };

export default async function MapPage({ searchParams }: PageProps<"/map">) {
  const { lat, lng, pref, kind, wished, list } = await searchParams;
  const { supabase } = await requireUser();
  const { data: lists, error } = await supabase
    .from("shrine_lists")
    .select("id, name")
    .order("created_at");
  if (error) throw new Error("リストを読み込めませんでした。");
  const focusLat = Number(lat);
  const focusLng = Number(lng);
  const focus =
    typeof lat === "string" &&
    typeof lng === "string" &&
    Number.isFinite(focusLat) &&
    Number.isFinite(focusLng)
      ? { lat: focusLat, lng: focusLng }
      : null;

  // 「探す」やリスト、都道府県コレクションから開いたときのしぼり込み
  const prefecture = PREFECTURES.find((p) => p === pref);
  const listed = lists.find((l) => l.id === list);
  const visit = listed
    ? (`list:${listed.id}` as const)
    : wished === "1"
      ? ("wished" as const)
      : ("all" as const);
  const preset =
    prefecture || kind === "shrine" || kind === "temple" || visit !== "all"
      ? {
          prefecture: prefecture ?? ("" as const),
          kinds: { shrine: kind !== "temple", temple: kind !== "shrine" },
          visit,
          shrineFaith: "" as const,
          templeFaith: "" as const,
        }
      : null;

  return (
    <>
      <PageHeader title="参拝マップ" backHref="/shrines" backLabel="探すへ戻る" />
      <ShrineMap focus={focus} preset={preset} lists={lists} />
    </>
  );
}
