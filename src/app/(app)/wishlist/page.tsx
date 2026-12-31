import type { Metadata } from "next";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";
import { WishlistRows } from "./wishlist-rows";

export const metadata: Metadata = { title: "行きたい" };

export default async function WishlistPage() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("wishlist")
    .select("shrine:shrines!inner(id, name, kind, prefecture, address, visits(visited_on))")
    .order("created_at", { ascending: false });
  if (error) throw new Error("「行きたい」リストを読み込めませんでした。");

  const rows = data.map(({ shrine: { visits, ...shrine } }) => ({
    ...shrine,
    lastVisitedOn:
      visits
        .map((v) => v.visited_on)
        .sort()
        .at(-1) ?? null,
  }));
  // まだ参拝していない寺社を先に、それぞれ新しく入れた順に並べる
  rows.sort((a, b) => Number(a.lastVisitedOn !== null) - Number(b.lastVisitedOn !== null));

  return (
    <>
      <PageHeader
        title="行きたい"
        backHref="/shrines"
        backLabel="探すへ戻る"
        actions={
          rows.length > 0 && (
            <ButtonLink href="/map?wished=1" variant="secondary">
              地図で見る
            </ButtonLink>
          )
        }
      />
      <WishlistRows initialRows={rows} />
    </>
  );
}
