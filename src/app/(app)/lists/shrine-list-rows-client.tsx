"use client";

import { useState } from "react";
import { ShrineRow } from "@/components/shrine-row";
import { ButtonLink, EmptyState } from "@/components/ui";
import { WishButton } from "@/components/wish-button";
import { SHRINE_KIND_LABELS, formatDateDots } from "@/lib/format";
import type { ListRow } from "./shrine-list-rows";

/** リストの中身。list がなければ「行きたい」 */
export function ShrineListRows({
  initialRows,
  list,
}: {
  initialRows: ListRow[];
  list?: { id: string; name: string };
}) {
  // 誤って外してもその場で戻せるように、画面を離れるまでは外した寺社も残しておく
  const [rows] = useState(initialRows);

  if (rows.length === 0) {
    return (
      <EmptyState>
        <p className="mb-4">
          {list
            ? "寺社のページで「リスト」を押すと、ここに入れられます。"
            : "気になる寺社のページや地図で「行きたい」を押すと、ここに並びます。"}
        </p>
        <ButtonLink href="/shrines">寺社を探す</ButtonLink>
      </EmptyState>
    );
  }

  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl bg-white shadow-sm">
      {rows.map((s) => (
        <li key={s.id} className="flex items-center pr-2">
          <div className="min-w-0 flex-1">
            <ShrineRow
              href={`/shrines/${s.id}`}
              shrine={s}
              detail={[
                s.lastVisitedOn && `${formatDateDots(s.lastVisitedOn)} 参拝済み`,
                SHRINE_KIND_LABELS[s.kind],
                `${s.prefecture ?? ""}${s.address ?? ""}`,
              ]
                .filter(Boolean)
                .join("・")}
            />
          </div>
          <WishButton shrineId={s.id} shrineName={s.name} list={list} initialWished compact />
        </li>
      ))}
    </ul>
  );
}
