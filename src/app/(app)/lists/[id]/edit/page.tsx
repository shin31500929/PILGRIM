import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";
import { deleteList, renameList } from "../../actions";
import { ListForm } from "../../list-form";

export const metadata: Metadata = { title: "リストの編集" };

export default async function EditListPage({ params }: PageProps<"/lists/[id]/edit">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: list } = await supabase
    .from("shrine_lists")
    .select("id, name")
    .eq("id", id)
    .maybeSingle();
  if (!list) notFound();

  return (
    <>
      <PageHeader
        title="リストの編集"
        backHref={`/lists/${list.id}`}
        backLabel="リストへ戻る"
        actions={
          <DeleteButton
            action={deleteList.bind(null, list.id)}
            confirmMessage={`リスト「${list.name}」を削除します。寺社や参拝の記録は消えません。よろしいですか？`}
          />
        }
      />
      <ListForm
        action={renameList.bind(null, list.id)}
        defaultName={list.name}
        submitLabel="保存する"
      />
    </>
  );
}
