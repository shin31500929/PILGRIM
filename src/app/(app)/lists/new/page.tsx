import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { createList } from "../actions";
import { ListForm } from "../list-form";

export const metadata: Metadata = { title: "新しいリスト" };

export default function NewListPage() {
  return (
    <>
      <PageHeader title="新しいリスト" backHref="/wishlist" backLabel="行きたいへ戻る" />
      <ListForm action={createList} submitLabel="作成する" />
    </>
  );
}
