import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { ShrineSearch } from "../../shrines/shrine-search";

export const metadata: Metadata = { title: "参拝を記録" };

/** 参拝した寺社を選ぶ */
export default async function ChooseVisitedShrinePage({ searchParams }: PageProps<"/visits/new">) {
  const { q, pref } = await searchParams;
  return (
    <>
      <PageHeader title="どこへ参拝しましたか？" />
      <ShrineSearch
        q={typeof q === "string" ? q : ""}
        prefecture={typeof pref === "string" ? pref : ""}
        action="/visits/new"
        registerFor="visit"
        linkTo={(id) => `/shrines/${id}/visits/new`}
      />
    </>
  );
}
