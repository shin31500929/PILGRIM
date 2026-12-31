"use client";

import { useState } from "react";
import { ShrineRow } from "@/components/shrine-row";
import { ButtonLink, EmptyState } from "@/components/ui";
import { WishButton } from "@/components/wish-button";
import type { ShrineKind } from "@/lib/database.types";
import { SHRINE_KIND_LABELS, formatDateDots } from "@/lib/format";

type Row = {
  id: string;
  name: string;
  kind: ShrineKind;
  prefecture: string | null;
  address: string | null;
  lastVisitedOn: string | null;
};

export function WishlistRows({ initialRows }: { initialRows: Row[] }) {
  // 誤って外してもその場で戻せるように、画面を離れるまでは外した寺社も残しておく
  const [rows] = useState(initialRows);

  if (rows.length === 0) {
    return (
      <EmptyState>
        <p className="mb-4">
          気になる寺社のページや地図で「行きたい」を押すと、ここに並びます。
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
          <WishButton shrineId={s.id} shrineName={s.name} initialWished compact />
        </li>
      ))}
    </ul>
  );
}
