import type { ShrineKind } from "@/lib/database.types";

export { ShrineListRows } from "./shrine-list-rows-client";

export type ListRow = {
  id: string;
  name: string;
  kind: ShrineKind;
  prefecture: string | null;
  address: string | null;
  lastVisitedOn: string | null;
};

/** まだ参拝していない寺社を先に、それぞれ渡された順のまま並べる */
export function toListRows(
  shrines: (Omit<ListRow, "lastVisitedOn"> & { visits: { visited_on: string }[] })[],
): ListRow[] {
  return shrines
    .map(({ visits, ...shrine }) => ({
      ...shrine,
      lastVisitedOn:
        visits
          .map((v) => v.visited_on)
          .sort()
          .at(-1) ?? null,
    }))
    .sort((a, b) => Number(a.lastVisitedOn !== null) - Number(b.lastVisitedOn !== null));
}
