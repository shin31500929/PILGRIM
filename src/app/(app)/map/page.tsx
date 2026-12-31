import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { PREFECTURES } from "@/lib/format";
import { ShrineMap } from "./shrine-map";

export const metadata: Metadata = { title: "参拝マップ" };

export default async function MapPage({ searchParams }: PageProps<"/map">) {
  const { lat, lng, pref, kind, wished } = await searchParams;
  const focusLat = Number(lat);
  const focusLng = Number(lng);
  const focus =
    typeof lat === "string" &&
    typeof lng === "string" &&
    Number.isFinite(focusLat) &&
    Number.isFinite(focusLng)
      ? { lat: focusLat, lng: focusLng }
      : null;

  // 「探す」「行きたい」や都道府県コレクションから開いたときのしぼり込み
  const prefecture = PREFECTURES.find((p) => p === pref);
  const preset =
    prefecture || kind === "shrine" || kind === "temple" || wished === "1"
      ? {
          prefecture: prefecture ?? ("" as const),
          kinds: { shrine: kind !== "temple", temple: kind !== "shrine" },
          visit: wished === "1" ? ("wished" as const) : ("all" as const),
        }
      : null;

  return (
    <>
      <PageHeader title="参拝マップ" backHref="/shrines" backLabel="探すへ戻る" />
      <ShrineMap focus={focus} preset={preset} />
    </>
  );
}
