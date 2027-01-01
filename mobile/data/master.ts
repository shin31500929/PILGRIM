import { normalizeSearchText } from "@/lib/search";
import { openDb, read, write } from "./idb";
import { restFetch } from "./remote";
import { setStatus } from "./status";
import type { Row } from "./store";

const CHUNK = 1000;
const SEPARATOR = "\n";
const DAY = 24 * 60 * 60 * 1000;

/** 全国の寺社のうち、検索と地図に使う列だけを並べたもの。i 番目どうしが同じ寺社 */
export type MasterIndex = {
  ids: string[];
  names: string[];
  kinds: string[];
  prefectures: string[];
  addresses: string[];
  searchTexts: string[];
  /** カンマ区切り */
  faiths: string[];
  precisions: string[];
  latitudes: Float64Array;
  longitudes: Float64Array;
  fromOsm: Uint8Array;
  hasWikipedia: Uint8Array;
};
const TEXT_COLUMNS = [
  "ids",
  "names",
  "kinds",
  "prefectures",
  "addresses",
  "searchTexts",
  "faiths",
  "precisions",
] as const;
type StoredIndex = Omit<MasterIndex, (typeof TEXT_COLUMNS)[number]> &
  Record<(typeof TEXT_COLUMNS)[number], string>;

type Current = { generation: string; count: number; signature: string; checkedAt: number };
type Progress = { generation: string; chunks: number; lastId: string; signature: string };

let dbPromise: Promise<IDBDatabase> | null = null;
function db() {
  return (dbPromise ??= openDb("pilgrim-shrines", { chunks: undefined, meta: undefined }));
}

let index: MasterIndex | null = null;
let current: Current | null = null;
let loading: Promise<MasterIndex | null> | null = null;
const chunkCache = new Map<number, Row[]>();

/** 保存した寺社データ。まだ保存し終えていなければ null */
export function masterIndex(): Promise<MasterIndex | null> {
  return (loading ??= (async () => {
    current = (await read<Current>(await db(), "meta", "current")) ?? null;
    const stored = current && (await read<StoredIndex>(await db(), "meta", "index"));
    index = stored
      ? {
          ...stored,
          ...(Object.fromEntries(
            TEXT_COLUMNS.map((c) => [c, stored[c].split(SEPARATOR)]),
          ) as Record<(typeof TEXT_COLUMNS)[number], string[]>),
        }
      : null;
    return index;
  })());
}

/** 番号順に並んだ ids から探す。なければ -1 */
export function indexOfId(ids: string[], id: string) {
  let low = 0;
  let high = ids.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (ids[middle] === id) return middle;
    if (ids[middle] < id) low = middle + 1;
    else high = middle - 1;
  }
  return -1;
}

/** 寺社のすべての項目。保存した寺社データにないものは含まれない */
export async function masterRows(ids: string[]): Promise<Row[]> {
  const master = await masterIndex();
  if (!master || !current) return [];
  const rows: Row[] = [];
  for (const id of ids) {
    const i = indexOfId(master.ids, id);
    if (i < 0) continue;
    const number = Math.floor(i / CHUNK);
    let chunk = chunkCache.get(number);
    if (!chunk) {
      const text = await read<string>(await db(), "chunks", `${current.generation}/${number}`);
      if (!text) continue;
      chunk = JSON.parse(text) as Row[];
      if (chunkCache.size >= 20) chunkCache.delete(chunkCache.keys().next().value!);
      chunkCache.set(number, chunk);
    }
    rows.push(chunk[i % CHUNK]);
  }
  return rows;
}

/** サーバーの寺社データの版。件数・最後に変わった日時・列の顔ぶれのどれかが変われば取り直す */
async function serverVersion(userId: string) {
  const response = await restFetch(
    userId,
    "shrines?select=*&user_id=is.null&order=updated_at.desc&limit=1",
    { headers: { Prefer: "count=exact" } },
  );
  const [latest] = (await response.json()) as Row[];
  const count = Number(response.headers.get("content-range")?.split("/")[1]);
  return {
    count,
    signature: latest ? `${count} ${latest.updated_at} ${Object.keys(latest).sort()}` : "",
  };
}

/**
 * 寺社データがなければ保存し、あれば1日に1回、新しくなっていないかを確かめる。
 * 途中で通信が切れても、次は続きから保存する
 */
export async function updateMaster(userId: string) {
  await masterIndex();
  if (current && Date.now() - current.checkedAt < DAY) return;
  const { count, signature } = await serverVersion(userId);
  if (!count) return;
  const database = await db();
  if (current?.signature === signature) {
    current = { ...current, checkedAt: Date.now() };
    await write(database, ["meta"], (tx) => tx.objectStore("meta").put(current, "current"));
    return;
  }

  let progress = await read<Progress>(database, "meta", "progress");
  if (progress?.signature !== signature)
    progress = { generation: crypto.randomUUID(), chunks: 0, lastId: "", signature };
  try {
    for (;;) {
      setStatus({ downloading: Math.min(1, (progress.chunks * CHUNK) / count) });
      const after = progress.lastId ? `&id=gt.${progress.lastId}` : "";
      const response = await restFetch(
        userId,
        `shrines?select=*&user_id=is.null&order=id&limit=${CHUNK}${after}`,
      );
      const rows = (await response.json()) as Row[];
      const done: Progress = {
        ...progress,
        chunks: progress.chunks + (rows.length > 0 ? 1 : 0),
        lastId: (rows.at(-1)?.id as string) ?? progress.lastId,
      };
      await write(database, ["chunks", "meta"], (tx) => {
        if (rows.length > 0)
          tx.objectStore("chunks").put(
            JSON.stringify(rows),
            `${done.generation}/${progress!.chunks}`,
          );
        tx.objectStore("meta").put(done, "progress");
      });
      progress = done;
      if (rows.length < CHUNK) break;
    }
    await activate(database, progress);
  } finally {
    setStatus({ downloading: null });
  }
}

/** 保存し終えた寺社データに切り替え、古いものを消す */
async function activate(database: IDBDatabase, { generation, chunks, signature }: Progress) {
  const text = Object.fromEntries(TEXT_COLUMNS.map((c) => [c, [] as string[]])) as Record<
    (typeof TEXT_COLUMNS)[number],
    string[]
  >;
  const numbers = { latitudes: [] as number[], longitudes: [] as number[] };
  const flags = { fromOsm: [] as number[], hasWikipedia: [] as number[] };
  const clean = (value: unknown) => String(value ?? "").replaceAll(SEPARATOR, " ");
  for (let n = 0; n < chunks; n++) {
    const chunk = await read<string>(database, "chunks", `${generation}/${n}`);
    for (const row of JSON.parse(chunk!) as Row[]) {
      text.ids.push(clean(row.id));
      text.names.push(clean(row.name));
      text.kinds.push(clean(row.kind));
      text.prefectures.push(clean(row.prefecture));
      text.addresses.push(clean(row.address));
      text.searchTexts.push(clean(row.search_text ?? searchText(row)));
      text.faiths.push(((row.faiths as string[] | undefined) ?? []).join(","));
      text.precisions.push(clean(row.location_precision));
      numbers.latitudes.push((row.latitude as number | null) ?? NaN);
      numbers.longitudes.push((row.longitude as number | null) ?? NaN);
      flags.fromOsm.push(row.osm_ref ? 1 : 0);
      flags.hasWikipedia.push(row.wikipedia ? 1 : 0);
    }
  }
  const stored: StoredIndex = {
    ...(Object.fromEntries(
      TEXT_COLUMNS.map((c) => [c, text[c].join(SEPARATOR)]),
    ) as Record<(typeof TEXT_COLUMNS)[number], string>),
    latitudes: Float64Array.from(numbers.latitudes),
    longitudes: Float64Array.from(numbers.longitudes),
    fromOsm: Uint8Array.from(flags.fromOsm),
    hasWikipedia: Uint8Array.from(flags.hasWikipedia),
  };
  const next: Current = {
    generation,
    count: text.ids.length,
    signature,
    checkedAt: Date.now(),
  };
  const old = current?.generation;
  await write(database, ["chunks", "meta"], (tx) => {
    tx.objectStore("meta").put(stored, "index");
    tx.objectStore("meta").put(next, "current");
    tx.objectStore("meta").delete("progress");
    if (old)
      tx.objectStore("chunks").delete(IDBKeyRange.bound(`${old}/`, `${old}/\uffff`));
  });
  chunkCache.clear();
  loading = null;
  await masterIndex();
}

/** データベースの search_text 列と同じ、検索用の文字列 */
export function searchText(row: Row) {
  return normalizeSearchText(
    `${row.name} ${row.name_kana ?? ""} ${row.prefecture ?? ""}${row.address ?? ""} ${row.city ?? ""}`,
  );
}
