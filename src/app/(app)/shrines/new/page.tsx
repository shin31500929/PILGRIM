import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { PREFECTURES } from "@/lib/format";
import { createShrine } from "../actions";
import { afterRegister, isAfterRegister } from "../after-register";
import { ShrineForm } from "../shrine-form";

export const metadata: Metadata = { title: "寺社を登録" };

export default async function NewShrinePage({ searchParams }: PageProps<"/shrines/new">) {
  const { name, pref, next } = await searchParams;
  // 参拝・御朱印の記録中に来たときは、登録したあと記録に進む
  const after = isAfterRegister(next) ? next : null;
  const backHref = after ? afterRegister[after].chooseHref : "/shrines";
  return (
    <>
      <PageHeader title="寺社を登録" backHref={backHref} />
      <p className="mb-4 text-sm text-stone-600">
        検索しても見つからない神社・寺院を登録できます。登録した寺社は、あなたにだけ表示されます。
      </p>
      <ShrineForm
        action={createShrine.bind(null, after)}
        defaults={{
          name: typeof name === "string" ? name.trim().slice(0, 200) : "",
          prefecture: PREFECTURES.find((p) => p === pref) ?? "",
        }}
        cancelHref={backHref}
        submitLabel={after ? "登録して記録へ" : "登録する"}
      />
    </>
  );
}
