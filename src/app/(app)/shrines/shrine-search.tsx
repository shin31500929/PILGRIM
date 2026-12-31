import Link from "next/link";
import type { ReactNode } from "react";
import { ShrineRow } from "@/components/shrine-row";
import { ButtonLink, EmptyState, buttonClass, inputClass } from "@/components/ui";
import type { ShrineKind } from "@/lib/database.types";
import { PREFECTURES, SHRINE_KIND_LABELS, formatDateDots } from "@/lib/format";
import { searchTerms } from "@/lib/search";
import { requireUser } from "@/lib/supabase/server";
import type { AfterRegister } from "./after-register";

const SEARCH_LIMIT = 50;

type Row = {
  id: string;
  name: string;
  kind: ShrineKind;
  prefecture: string | null;
  address: string | null;
  visitCount: number;
  lastVisitedOn: string | null;
};

function toRows(
  shrines: {
    id: string;
    name: string;
    kind: ShrineKind;
    prefecture: string | null;
    address: string | null;
    visits: { visited_on: string }[];
  }[],
): Row[] {
  return shrines.map((s) => {
    const dates = s.visits.map((v) => v.visited_on).sort();
    return { ...s, visitCount: dates.length, lastVisitedOn: dates.at(-1) ?? null };
  });
}

/** 名前や地名で寺社を探す。q がなければ自分が記録した寺社を表示する */
export async function ShrineSearch({
  q,
  prefecture,
  linkTo,
  action,
  registerFor,
  children,
}: {
  q: string;
  prefecture: string;
  /** 各寺社のリンク先 */
  linkTo: (id: string) => string;
  /** 検索フォームの送信先（このページ自身） */
  action: string;
  /** 寺社を登録したあと、そのまま記録に進むとき */
  registerFor?: AfterRegister;
  /** 検索していないときだけ、検索欄の下に表示する */
  children?: ReactNode;
}) {
  const { supabase, user } = await requireUser();
  const query = q.trim();
  const terms = searchTerms(query);
  const pref = (PREFECTURES as readonly string[]).includes(prefecture) ? prefecture : "";
  let rows: Row[];
  let heading: string;

  const registerParams = new URLSearchParams();
  if (query) registerParams.set("name", query);
  if (pref) registerParams.set("pref", pref);
  if (registerFor) registerParams.set("next", registerFor);
  const registerHref = `/shrines/new${registerParams.size > 0 ? `?${registerParams}` : ""}`;

  if (terms.length > 0) {
    const { data, error } = await supabase.rpc("search_shrines", {
      terms,
      pref: pref || null,
      max_rows: SEARCH_LIMIT,
    });
    if (error) throw new Error("寺社を検索できませんでした。");
    rows = data.map((s) => ({
      ...s,
      visitCount: s.visit_count,
      lastVisitedOn: s.last_visited_on,
    }));
    heading =
      rows.length >= SEARCH_LIMIT
        ? `「${query}」の検索結果（先頭 ${SEARCH_LIMIT} 件。都道府県で絞り込めます）`
        : `「${query}」の検索結果（${rows.length} 件）`;
  } else {
    // 参拝・御朱印・メモのいずれかを記録した寺社と、自分で登録した寺社
    const [visits, goshuin, notes, own] = await Promise.all([
      supabase.from("visits").select("shrine_id"),
      supabase.from("goshuin").select("shrine_id"),
      supabase.from("shrine_notes").select("shrine_id"),
      supabase.from("shrines").select("id").eq("user_id", user.id),
    ]);
    const ids = new Set([
      ...(visits.data ?? []).map((r) => r.shrine_id),
      ...(goshuin.data ?? []).map((r) => r.shrine_id),
      ...(notes.data ?? []).map((r) => r.shrine_id),
      ...(own.data ?? []).map((r) => r.id),
    ]);
    let data: Parameters<typeof toRows>[0] = [];
    if (ids.size > 0) {
      let builder = supabase
        .from("shrines")
        .select("id, name, kind, prefecture, address, visits(visited_on)")
        .in("id", [...ids])
        .order("name");
      if (pref) builder = builder.eq("prefecture", pref);
      const res = await builder;
      if (res.error) throw new Error("寺社の一覧を読み込めませんでした。");
      data = res.data;
    }
    rows = toRows(data);
    heading = `ご縁のあった寺社（${rows.length} 件）`;
  }

  return (
    <div className="space-y-6">
      <form
        action={action}
        className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_auto_auto]"
      >
        <label htmlFor="shrine-q" className="sr-only">
          寺社名・地名
        </label>
        <input
          id="shrine-q"
          name="q"
          type="search"
          maxLength={100}
          defaultValue={q}
          placeholder="寺社名・ふりがな・地名（例：伏見 稲荷）"
          className={`${inputClass} col-span-2 sm:col-span-1`}
        />
        <label htmlFor="shrine-pref" className="sr-only">
          都道府県
        </label>
        <select id="shrine-pref" name="pref" defaultValue={pref} className={inputClass}>
          <option value="">全国</option>
          {PREFECTURES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <button type="submit" className={buttonClass("primary")}>
          探す
        </button>
      </form>

      {terms.length === 0 && children}

      <section className="space-y-3">
        <h2 className="font-serif text-lg font-semibold text-stone-900">{heading}</h2>
        {rows.length === 0 ? (
          <EmptyState>
            {terms.length > 0 ? (
              <>
                <p>見つかりませんでした。名前や地名の一部だけで探すと見つかることがあります。</p>
                <ButtonLink href={registerHref} className="mt-5">
                  この寺社を登録する
                </ButtonLink>
              </>
            ) : (
              <p>
                参拝・御朱印・メモを記録した寺社がここに並びます。
                <Link href="/map" className="text-vermilion underline">
                  地図
                </Link>
                や上の検索から寺社を開いて記録できます。
              </p>
            )}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl bg-white shadow-sm">
            {rows.map((s) => (
              <li key={s.id}>
                <ShrineRow
                  href={linkTo(s.id)}
                  shrine={s}
                  detail={[SHRINE_KIND_LABELS[s.kind], `${s.prefecture ?? ""}${s.address ?? ""}`]
                    .filter(Boolean)
                    .join("・")}
                  aside={
                    s.visitCount > 0 ? (
                      <>
                        <span className="block font-medium text-vermilion">
                          参拝 {s.visitCount} 回
                        </span>
                        <span className="block text-stone-500">
                          {formatDateDots(s.lastVisitedOn!)}
                        </span>
                      </>
                    ) : (
                      <span className="text-stone-500">未参拝</span>
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
        {!(terms.length > 0 && rows.length === 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">
            <p className="text-sm text-stone-600">探している寺社が見つからないときは</p>
            <ButtonLink href={registerHref} variant="secondary">
              寺社を登録する
            </ButtonLink>
          </div>
        )}
      </section>
    </div>
  );
}
