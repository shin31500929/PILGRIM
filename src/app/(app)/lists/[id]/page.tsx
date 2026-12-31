import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";
import { ListTabs } from "../list-tabs";
import { ShrineListRows, toListRows } from "../shrine-list-rows";

export const metadata: Metadata = { title: "リスト" };

export default async function ListPage({ params }: PageProps<"/lists/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: list } = await supabase
    .from("shrine_lists")
    .select(
      "id, name, shrine_list_items(shrine:shrines!inner(id, name, kind, prefecture, address, visits(visited_on)))",
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "shrine_list_items", ascending: false })
    .maybeSingle();
  if (!list) notFound();
  const rows = toListRows(list.shrine_list_items.map((item) => item.shrine));

  return (
    <>
      <PageHeader
        title={list.name}
        backHref="/shrines"
        backLabel="探すへ戻る"
        actions={
          <>
            {rows.length > 0 && (
              <ButtonLink href={`/map?list=${list.id}`} variant="secondary">
                地図で見る
              </ButtonLink>
            )}
            <ButtonLink href={`/lists/${list.id}/edit`} variant="secondary">
              編集
            </ButtonLink>
          </>
        }
      />
      <ListTabs current={list.id} />
      <ShrineListRows key={list.id} initialRows={rows} list={{ id: list.id, name: list.name }} />
    </>
  );
}
