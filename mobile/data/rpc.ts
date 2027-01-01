import type { MapShrines } from "@/lib/database.types";
import { normalizeSearchText } from "@/lib/search";
import { type MasterIndex, searchText } from "./master";
import type { Row, Store } from "./store";

/** 検索と地図で使う寺社1件。寺社マスタと、自分で登録した寺社をそろえて扱う */
type Entry = {
  id: string;
  name: string;
  kind: string;
  prefecture: string | null;
  address: string | null;
  faiths: string[];
};

function ownEntry(row: Row): Entry & { text: string } {
  return {
    id: row.id as string,
    name: row.name as string,
    kind: row.kind as string,
    prefecture: row.prefecture as string | null,
    address: row.address as string | null,
    faiths: (row.faiths as string[] | undefined) ?? [],
    text: searchText(row),
  };
}

function masterEntry(m: MasterIndex, i: number): Entry {
  return {
    id: m.ids[i],
    name: m.names[i],
    kind: m.kinds[i],
    prefecture: m.prefectures[i] || null,
    address: m.addresses[i] || null,
    faiths: m.faiths[i] ? m.faiths[i].split(",") : [],
  };
}

const hasFaith = (joined: string, faith: string) => `,${joined},`.includes(`,${faith},`);
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** supabase/migrations の search_shrines と同じ結果を返す。変えるときは両方をそろえること */
export function searchShrines(
  store: Store,
  master: MasterIndex,
  args: { terms: string[]; pref?: string | null; max_rows?: number; faith?: string | null },
) {
  const { terms, pref, faith } = args;
  const visits = new Map<string, { count: number; last: string }>();
  for (const v of store.rows("visits")) {
    const id = v.shrine_id as string;
    const on = v.visited_on as string;
    const seen = visits.get(id);
    visits.set(id, {
      count: (seen?.count ?? 0) + 1,
      last: seen && seen.last > on ? seen.last : on,
    });
  }

  const found: { entry: Entry; rank: number; wikipedia: boolean }[] = [];
  const add = (entry: Entry, wikipedia: boolean) => {
    const name = normalizeSearchText(entry.name);
    const rank = terms.includes(name)
      ? 0
      : terms.some((t) => name.startsWith(t))
        ? 1
        : terms.some((t) => name.includes(t))
          ? 2
          : 3;
    found.push({ entry, rank, wikipedia });
  };
  for (let i = 0; i < master.ids.length; i++) {
    if (pref && master.prefectures[i] !== pref) continue;
    if (faith && !hasFaith(master.faiths[i], faith)) continue;
    const text = master.searchTexts[i];
    if (terms.every((t) => text.includes(t)))
      add(masterEntry(master, i), master.hasWikipedia[i] === 1);
  }
  for (const row of store.rows("shrines")) {
    const entry = ownEntry(row);
    if (pref && entry.prefecture !== pref) continue;
    if (faith && !entry.faiths.includes(faith)) continue;
    if (terms.every((t) => entry.text.includes(t))) add(entry, false);
  }

  return found
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(visits.has(b.entry.id)) - Number(visits.has(a.entry.id)) ||
        Number(b.wikipedia) - Number(a.wikipedia) ||
        compare(a.entry.name, b.entry.name) ||
        compare(a.entry.id, b.entry.id),
    )
    .slice(0, Math.min(Math.max(args.max_rows ?? 50, 1), 200))
    .map(({ entry: { id, name, kind, prefecture, address } }) => ({
      id,
      name,
      kind,
      prefecture,
      address,
      visit_count: visits.get(id)?.count ?? 0,
      last_visited_on: visits.get(id)?.last ?? null,
    }));
}

type MapArgs = {
  south: number;
  west: number;
  north: number;
  east: number;
  kinds?: string[] | null;
  pref?: string | null;
  recorded?: boolean | null;
  max_rows?: number;
  only_wished?: boolean;
  only_mine?: boolean;
  only_list?: string | null;
  shrine_faith?: string | null;
  temple_faith?: string | null;
};

/** supabase/migrations の map_shrines と同じ結果を返す。変えるときは両方をそろえること */
export function mapShrines(store: Store, master: MasterIndex, args: MapArgs): MapShrines {
  const idsOf = (rows: Row[]) => new Set(rows.map((r) => r.shrine_id as string));
  const visited = idsOf(store.rows("visits"));
  const goshuin = idsOf(store.rows("goshuin"));
  const wished = idsOf(store.rows("wishlist"));
  const listed = args.only_list
    ? idsOf(store.rows("shrine_list_items").filter((i) => i.list_id === args.only_list))
    : null;

  const mine: MapShrines["shrines"] = [];
  const others: (() => MapShrines["shrines"][number])[] = [];
  const consider = (
    id: string,
    kind: string,
    prefecture: string,
    faiths: string,
    latitude: number,
    longitude: number,
    build: () => Omit<MapShrines["shrines"][number], "visited" | "has_goshuin" | "wished">,
  ) => {
    // 位置が分からない（NaN の）寺社もここで外れる
    if (!(latitude >= args.south && latitude <= args.north)) return;
    if (!(longitude >= args.west && longitude <= args.east)) return;
    if (args.kinds && !args.kinds.includes(kind)) return;
    if (args.pref && prefecture !== args.pref) return;
    if (args.shrine_faith && kind === "shrine" && !hasFaith(faiths, args.shrine_faith)) return;
    if (args.temple_faith && kind === "temple" && !hasFaith(faiths, args.temple_faith)) return;
    if (listed && !listed.has(id)) return;
    const flags = {
      visited: visited.has(id),
      has_goshuin: goshuin.has(id),
      wished: wished.has(id),
    };
    const recorded = flags.visited || flags.has_goshuin;
    if (typeof args.recorded === "boolean" && recorded !== args.recorded) return;
    if (args.only_wished && !flags.wished) return;
    if (args.only_mine && !recorded && !flags.wished) return;
    if (recorded || flags.wished) mine.push({ ...build(), ...flags });
    else others.push(() => ({ ...build(), ...flags }));
  };

  for (const row of store.rows("shrines")) {
    const { id, name, kind, faiths } = ownEntry(row);
    const latitude = (row.latitude as number | null) ?? NaN;
    const longitude = (row.longitude as number | null) ?? NaN;
    consider(id, kind, String(row.prefecture), faiths.join(","), latitude, longitude, () => ({
      id,
      name,
      kind: kind as MapShrines["shrines"][number]["kind"],
      latitude,
      longitude,
      location_precision: row.location_precision as "exact" | null,
      faiths,
      from_osm: false,
    }));
  }
  for (let i = 0; i < master.ids.length; i++) {
    const latitude = master.latitudes[i];
    const longitude = master.longitudes[i];
    consider(
      master.ids[i],
      master.kinds[i],
      master.prefectures[i],
      master.faiths[i],
      latitude,
      longitude,
      () => {
        const { id, name, kind, faiths } = masterEntry(master, i);
        return {
          id,
          name,
          kind: kind as MapShrines["shrines"][number]["kind"],
          latitude,
          longitude,
          location_precision: (master.precisions[i] || null) as "exact" | null,
          faiths,
          from_osm: master.fromOsm[i] === 1,
        };
      },
    );
  }
  const limit = Math.min(Math.max(args.max_rows ?? 3000, 1), 5000);
  return {
    total: mine.length + others.length,
    shrines: [
      ...mine,
      ...others.slice(0, Math.max(0, limit - mine.length)).map((build) => build()),
    ].slice(0, limit),
  };
}
