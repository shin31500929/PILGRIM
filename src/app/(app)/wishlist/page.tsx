import type { Metadata } from "next";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";
import { ListTabs } from "../lists/list-tabs";
import { ShrineListRows, toListRows } from "../lists/shrine-list-rows";

export const metadata: Metadata = { title: "行きたい" };

export default async function WishlistPage() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("wishlist")
    .select("shrine:shrines!inner(id, name, kind, prefecture, address, visits(visited_on))")
    .order("created_at", { ascending: false });
  if (error) throw new Error("「行きたい」リストを読み込めませんでした。");

  const rows = toListRows(data.map((w) => w.shrine));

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
      <ListTabs current="wishlist" />
      <ShrineListRows initialRows={rows} />
    </>
  );
}
