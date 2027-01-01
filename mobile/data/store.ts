import type { User } from "@supabase/supabase-js";
import { openDb, read, result, write } from "./idb";
import { setStatus } from "./status";

export type Row = Record<string, unknown>;

/** 自分の記録のテーブルと主キー。known_shrines は、記録から参照している寺社マスタの控え */
export const KEYS = {
  shrines: ["id"],
  visits: ["id"],
  goshuin: ["id"],
  visit_photos: ["id"],
  shrine_notes: ["user_id", "shrine_id"],
  wishlist: ["user_id", "shrine_id"],
  shrine_lists: ["id"],
  shrine_list_items: ["list_id", "shrine_id"],
  known_shrines: ["id"],
} as const;
export type Table = keyof typeof KEYS;
export const TABLES = Object.keys(KEYS) as Table[];

/** サーバーにまだ送っていない変更。付けた順に送る */
export type Op =
  | { kind: "rest"; method: string; path: string; prefer: string; body: unknown }
  | { kind: "upload"; bucket: string; path: string }
  | { kind: "remove"; bucket: string; paths: string[] }
  | { kind: "profile"; data: Row };

type Change = { table: Table; key: string; row: Row | null };
type Commit = {
  changes?: Change[];
  ops?: Op[];
  /** null は削除 */
  files?: { bucket: string; path: string; blob: Blob | null }[];
};

export function rowKey(table: Table, row: Row) {
  return KEYS[table].map((k) => row[k]).join("/");
}

/** iPhone の中に保存した、1人分の記録と写真 */
export class Store {
  readonly tables = new Map<Table, Map<string, Row>>(TABLES.map((t) => [t, new Map()]));
  /** 変更するたびに増える。受信中に変更があったかを調べるのに使う */
  version = 0;
  /** 一度でもサーバーの記録を受け取ったか */
  pulled = false;
  private readonly urls = new Map<string, string>();

  private constructor(
    private readonly db: IDBDatabase,
    readonly userId: string,
  ) {}

  static async open(user: User) {
    const db = await openDb(`pilgrim-user-${user.id}`, {
      rows: undefined,
      outbox: { autoIncrement: true },
      files: undefined,
      meta: undefined,
    });
    const store = new Store(db, user.id);
    const tx = db.transaction(["rows", "meta"]);
    const [keys, rows, pulled] = await Promise.all([
      result(tx.objectStore("rows").getAllKeys()),
      result<Row[]>(tx.objectStore("rows").getAll()),
      result(tx.objectStore("meta").get("pulled")),
    ]);
    keys.forEach((k, i) => {
      const [table, key] = k as [Table, string];
      store.tables.get(table)?.set(key, rows[i]);
    });
    store.pulled = pulled === true;
    await store.countPending();
    return store;
  }

  rows(table: Table) {
    return [...this.tables.get(table)!.values()];
  }

  /** 記録の変更と、サーバーへ送る予定を一緒に保存する */
  async commit({ changes = [], ops = [], files = [] }: Commit) {
    await write(this.db, ["rows", "outbox", "files"], (tx) => {
      for (const { table, key, row } of changes) {
        if (row) tx.objectStore("rows").put(row, [table, key]);
        else tx.objectStore("rows").delete([table, key]);
      }
      for (const { bucket, path, blob } of files) {
        if (blob) tx.objectStore("files").put(blob, `${bucket}/${path}`);
        else tx.objectStore("files").delete(`${bucket}/${path}`);
      }
      for (const op of ops) tx.objectStore("outbox").add(op);
    });
    for (const { table, key, row } of changes) {
      if (row) this.tables.get(table)!.set(key, row);
      else this.tables.get(table)!.delete(key);
    }
    if (ops.length > 0) {
      this.version++;
      await this.countPending();
    }
  }

  async countPending() {
    const pending = await result(this.db.transaction("outbox").objectStore("outbox").count());
    setStatus({ pending });
    return pending;
  }

  async firstOp(): Promise<{ id: IDBValidKey; op: Op } | null> {
    const cursor = await result(this.db.transaction("outbox").objectStore("outbox").openCursor());
    return cursor && { id: cursor.key, op: cursor.value as Op };
  }

  async finishOp(id: IDBValidKey) {
    await write(this.db, ["outbox"], (tx) => tx.objectStore("outbox").delete(id));
    await this.countPending();
  }

  /** サーバーの記録で置き換える。中身が変わったら true */
  async replaceAll(next: Map<Table, Row[]>) {
    const changes: Change[] = [];
    for (const [table, rows] of next) {
      const current = this.tables.get(table)!;
      const keep = new Set<string>();
      for (const row of rows) {
        const key = rowKey(table, row);
        keep.add(key);
        if (!sameRow(current.get(key), row)) changes.push({ table, key, row });
      }
      for (const key of current.keys()) if (!keep.has(key)) changes.push({ table, key, row: null });
    }
    await this.commit({ changes });
    const first = !this.pulled;
    if (first) {
      await write(this.db, ["meta"], (tx) => tx.objectStore("meta").put(true, "pulled"));
      this.pulled = true;
    }
    return first || changes.length > 0;
  }

  file(bucket: string, path: string) {
    return read<Blob>(this.db, "files", `${bucket}/${path}`);
  }

  async fileKeys() {
    return (await result(
      this.db.transaction("files").objectStore("files").getAllKeys(),
    )) as string[];
  }

  /** 保存した写真を表示するための URL。保存していなければ null */
  async fileUrl(bucket: string, path: string) {
    const key = `${bucket}/${path}`;
    const known = this.urls.get(key);
    if (known) return known;
    const blob = await this.file(bucket, path);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.urls.set(key, url);
    return url;
  }

  close() {
    this.db.close();
    this.urls.forEach((url) => URL.revokeObjectURL(url));
  }

  /** この iPhone から、この人の記録を消す（サーバーの記録は残る） */
  destroy() {
    this.close();
    indexedDB.deleteDatabase(`pilgrim-user-${this.userId}`);
  }
}

function sameRow(a: Row | undefined, b: Row) {
  if (!a) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
}
