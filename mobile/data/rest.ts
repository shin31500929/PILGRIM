import { masterIndex, masterRows } from "./master";
import { RejectedError, restFetch } from "./remote";
import { mapShrines, searchShrines } from "./rpc";
import { type Op, type Row, type Store, type Table, KEYS, rowKey } from "./store";

/**
 * Supabase のデータの API（PostgREST）のうち、このアプリが使う書き方だけに、iPhone の中の記録で答える。
 * こうしておくと、画面や Server Action はサイトと同じコードのまま動く。
 * 知らない書き方はエラーにするので、画面側で新しい書き方を使ったらここに足す
 */

type Relation = { table: Table; many: boolean; column: string };
const SHRINE: Relation = { table: "shrines", many: false, column: "shrine_id" };
const RELATIONS: Partial<Record<Table, Record<string, Relation>>> = {
  shrines: {
    visits: { table: "visits", many: true, column: "shrine_id" },
    goshuin: { table: "goshuin", many: true, column: "shrine_id" },
    shrine_notes: { table: "shrine_notes", many: true, column: "shrine_id" },
    wishlist: { table: "wishlist", many: true, column: "shrine_id" },
  },
  visits: {
    shrines: SHRINE,
    goshuin: { table: "goshuin", many: true, column: "visit_id" },
    visit_photos: { table: "visit_photos", many: true, column: "visit_id" },
  },
  goshuin: { shrines: SHRINE, visits: { table: "visits", many: false, column: "visit_id" } },
  visit_photos: { visits: { table: "visits", many: false, column: "visit_id" } },
  shrine_notes: { shrines: SHRINE },
  wishlist: { shrines: SHRINE },
  shrine_lists: {
    shrine_list_items: { table: "shrine_list_items", many: true, column: "list_id" },
  },
  shrine_list_items: { shrines: SHRINE },
};

/** 消したときに、一緒に消える記録（データベースの on delete cascade） */
const CASCADES: Partial<Record<Table, [Table, string][]>> = {
  shrines: [
    ["visits", "shrine_id"],
    ["goshuin", "shrine_id"],
    ["shrine_notes", "shrine_id"],
    ["wishlist", "shrine_id"],
    ["shrine_list_items", "shrine_id"],
  ],
  visits: [["visit_photos", "visit_id"]],
  shrine_lists: [["shrine_list_items", "list_id"]],
};

/** 保存するときに省かれた列の値（データベースの既定値） */
const EMPTY: Partial<Record<Table, Row>> = {
  shrines: {
    source: "user",
    name_kana: null,
    city: null,
    denomination: null,
    wikipedia: null,
    wikidata: null,
    corporate_number: null,
    osm_ref: null,
    faiths: [],
  },
  visits: { notes: null },
  goshuin: { visit_id: null, received_on: null, notes: null, original_path: null },
};
const HAS_UPDATED_AT: Table[] = ["shrines", "visits", "goshuin", "shrine_notes"];

class RestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
const unsupported = (what: string) =>
  new RestError(400, "PGRST100", `アプリの中のデータでは使えない書き方です: ${what}`);

// --- 条件・並び順 -------------------------------------------------------------

type Filter = { column: string; test: (value: unknown) => boolean; values: string[] | null };
type Order = { column: string; descending: boolean; nullsFirst: boolean };
type Modifiers = { filters: Filter[]; orders: Order[]; limit: number | null };

function parseFilter(column: string, text: string): Filter {
  const [, operator, value] = text.match(/^(\w+)\.([^]*)$/) ?? [];
  if (operator === "eq")
    return { column, values: [value], test: (v) => v !== null && String(v) === value };
  if (operator === "in") {
    const values = value
      .slice(1, -1)
      .split(",")
      .map((v) => v.replace(/^"(.*)"$/, "$1"));
    return { column, values, test: (v) => values.includes(String(v)) };
  }
  throw unsupported(`${column}=${text}`);
}

function parseOrders(text: string): Order[] {
  return text.split(",").map((item) => {
    const [column, ...options] = item.split(".");
    const descending = options.includes("desc");
    return {
      column,
      descending,
      nullsFirst:
        options.includes("nullsfirst") || (descending && !options.includes("nullslast")),
    };
  });
}

/** 埋め込んだ表への条件（visits.order= など）も、その表ごとにまとめる。キーは "" か "visits" */
function parseModifiers(params: URLSearchParams) {
  const byPath = new Map<string, Modifiers>();
  const at = (path: string) => {
    if (!byPath.has(path)) byPath.set(path, { filters: [], orders: [], limit: null });
    return byPath.get(path)!;
  };
  for (const [name, value] of params) {
    if (["select", "columns", "on_conflict"].includes(name)) continue;
    const dot = name.lastIndexOf(".");
    const path = name.slice(0, Math.max(dot, 0));
    const last = name.slice(dot + 1);
    if (last === "order") at(path).orders.push(...parseOrders(value));
    else if (last === "limit") at(path).limit = Number(value);
    else if (["offset", "or", "and"].includes(last)) throw unsupported(name);
    else at(path).filters.push(parseFilter(last, value));
  }
  return (path: string) => at(path);
}

function compareValues(column: string, a: unknown, b: unknown) {
  // サーバーの日時と iPhone の日時では、秒より細かい桁の数が違う
  const value = (v: unknown) => (column.endsWith("_at") ? Date.parse(v as string) : v);
  const [x, y] = [value(a) as string, value(b) as string];
  return x < y ? -1 : x > y ? 1 : 0;
}

function arrange(rows: Row[], { filters, orders, limit }: Modifiers) {
  const kept = rows.filter((r) => filters.every((f) => f.test(r[f.column] ?? null)));
  kept.sort((a, b) => {
    for (const { column, descending, nullsFirst } of orders) {
      const [x, y] = [a[column] ?? null, b[column] ?? null];
      if (x === null && y === null) continue;
      if (x === null || y === null) return (x === null) === nullsFirst ? -1 : 1;
      const order = compareValues(column, x, y);
      if (order !== 0) return descending ? -order : order;
    }
    return 0;
  });
  return limit === null ? kept : kept.slice(0, limit);
}

// --- select ------------------------------------------------------------------

type Select = {
  all: boolean;
  columns: string[];
  embeds: { alias: string; relation: string; inner: boolean; select: Select }[];
};

function parseSelect(text: string): Select {
  const select: Select = { all: false, columns: [], embeds: [] };
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (i === text.length || (text[i] === "," && depth === 0)) {
      const item = text.slice(start, i).trim();
      start = i + 1;
      const embed = item.match(/^(?:(\w+):)?(\w+)(!inner)?\(([^]*)\)$/);
      if (embed)
        select.embeds.push({
          alias: embed[1] ?? embed[2],
          relation: embed[2],
          inner: Boolean(embed[3]),
          select: parseSelect(embed[4]),
        });
      else if (item === "*") select.all = true;
      else if (/^\w+$/.test(item)) select.columns.push(item);
      else if (item) throw unsupported(item);
    }
  }
  return select;
}

/** 寺社を探す。自分で登録した寺社、控え、保存した寺社データの順に見て、なければサーバーに聞く */
async function shrinesById(store: Store, ids: string[]): Promise<Map<string, Row>> {
  const found = new Map<string, Row>();
  const missing: string[] = [];
  for (const id of new Set(ids)) {
    const row: Row | undefined =
      store.tables.get("shrines")!.get(id) ?? store.tables.get("known_shrines")!.get(id);
    if (row) found.set(id, row);
    else missing.push(id);
  }
  for (const row of await masterRows(missing)) found.set(row.id as string, row);
  const unknown = missing.filter((id) => !found.has(id));
  // 寺社データを保存し終えていれば、そこにない寺社は本当にない
  if (unknown.length > 0 && !(await masterIndex()) && navigator.onLine) {
    try {
      for (const row of await fetchShrines(store.userId, unknown)) {
        found.set(row.id as string, row);
        await store.commit({
          changes: [{ table: "known_shrines", key: row.id as string, row }],
        });
      }
    } catch (error) {
      console.warn("寺社を読み込めませんでした", error);
    }
  }
  return found;
}

export async function fetchShrines(userId: string, ids: string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const response = await restFetch(
      userId,
      `shrines?select=*&id=in.(${ids.slice(i, i + 100).join(",")})`,
    );
    rows.push(...((await response.json()) as Row[]));
  }
  return rows;
}

async function shape(
  store: Store,
  table: Table,
  rows: Row[],
  select: Select,
  modifiers: (path: string) => Modifiers,
  path = "",
): Promise<Row[]> {
  const shaped = rows.map((row) => {
    if (select.all) return { ...row };
    return Object.fromEntries(select.columns.map((c) => [c, row[c] ?? null]));
  });
  const dropped = new Set<number>();
  for (const { alias, relation: name, inner, select: child } of select.embeds) {
    const relation = RELATIONS[table]?.[name];
    if (!relation) throw unsupported(`${table} → ${name}`);
    const prefix = path ? `${path}.` : "";
    const own = modifiers(prefix + alias);
    const childPath = prefix + alias;

    let children: Row[];
    if (relation.many) {
      const ids = new Set(rows.map((r) => r.id));
      children = store.rows(relation.table).filter((r) => ids.has(r[relation.column]));
    } else {
      const ids = rows.map((r) => r[relation.column]).filter((id) => id !== null) as string[];
      children =
        relation.table === "shrines"
          ? [...(await shrinesById(store, ids)).values()]
          : store.rows(relation.table).filter((r) => ids.includes(r.id as string));
    }
    const arranged = arrange(children, { ...own, limit: null });
    const shapedChildren = await shape(store, relation.table, arranged, child, modifiers, childPath);
    const pairs = arranged.map((row, i) => [row, shapedChildren[i]] as const);
    if (relation.many) {
      const groups = new Map<unknown, Row[]>();
      for (const [row, value] of pairs) {
        if (!value) continue;
        const key = row[relation.column];
        groups.set(key, [...(groups.get(key) ?? []), value]);
      }
      rows.forEach((row, i) => {
        const group = (groups.get(row.id) ?? []).slice(0, own.limit ?? undefined);
        shaped[i][alias] = group;
        if (inner && group.length === 0) dropped.add(i);
      });
    } else {
      const byId = new Map(pairs.map(([row, value]) => [row.id, value]));
      rows.forEach((row, i) => {
        shaped[i][alias] = byId.get(row[relation.column]) ?? null;
        if (inner && !shaped[i][alias]) dropped.add(i);
      });
    }
  }
  // 呼び出し元が元の行と対応を取れるよう、!inner で外れた行は穴のまま返す
  for (const i of dropped) delete shaped[i];
  return shaped;
}

// --- 読み書き ----------------------------------------------------------------

async function candidates(store: Store, table: Table, { filters }: Modifiers): Promise<Row[]> {
  if (table !== "shrines") return store.rows(table);
  const byId = filters.find((f) => f.column === "id");
  if (byId?.values) return [...(await shrinesById(store, byId.values)).values()];
  if (filters.some((f) => f.column === "user_id")) return store.rows("shrines");
  throw unsupported("条件のない shrines の一覧");
}

async function select(store: Store, table: Table, params: URLSearchParams) {
  const modifiers = parseModifiers(params);
  const top = modifiers("");
  const rows = arrange(await candidates(store, table, top), { ...top, limit: null });
  const shaped = await shape(store, table, rows, parseSelect(params.get("select") ?? "*"), modifiers);
  const kept = shaped.filter(Boolean);
  return { rows: top.limit === null ? kept : kept.slice(0, top.limit), total: kept.length };
}

function now() {
  return new Date().toISOString().replace("Z", "+00:00");
}

function complete(store: Store, table: Table, input: Row): Row {
  const time = now();
  return {
    ...(KEYS[table].length === 1 && { id: crypto.randomUUID() }),
    ...(table !== "shrine_list_items" && { user_id: store.userId }),
    created_at: time,
    ...(HAS_UPDATED_AT.includes(table) && { updated_at: time }),
    ...input,
  };
}

async function insert(
  store: Store,
  table: Table,
  input: Row[],
  resolution: "ignore" | "merge" | null,
) {
  const changes: { table: Table; key: string; row: Row }[] = [];
  const sent: Row[] = [];
  for (const item of input) {
    const row = complete(store, table, item);
    const key = rowKey(table, row);
    const existing = store.tables.get(table)!.get(key);
    if (existing && resolution === "ignore") continue;
    if (existing && !resolution) throw new RestError(409, "23505", "同じ記録がすでにあります。");
    checkListName(store, table, row);
    if (existing) delete row.created_at;
    changes.push({ table, key, row: { ...EMPTY[table], ...existing, ...row } });
    sent.push(row);
  }
  if (sent.length === 0) return [];
  // 送ったあとに応答を受け取れず、もう一度送っても二重にならないようにする
  const prefer = `resolution=${resolution === "merge" ? "merge" : "ignore"}-duplicates,return=minimal`;
  const op: Op = {
    kind: "rest",
    method: "POST",
    path: `${table}?on_conflict=${KEYS[table].join(",")}`,
    prefer,
    body: sent,
  };
  await store.commit({ changes, ops: [op] });
  return changes.map((c) => c.row);
}

/** リストの名前は、1人の中で重ならない（データベースの unique 制約） */
function checkListName(store: Store, table: Table, row: Row) {
  if (table !== "shrine_lists") return;
  if (store.rows(table).some((l) => l.name === row.name && l.id !== row.id))
    throw new RestError(409, "23505", "同じ名前のリストがあります。");
}

/** 書き換えてよい行。寺社マスタは誰も書き換えられない */
function targets(store: Store, table: Table, params: URLSearchParams) {
  const top = parseModifiers(params)("");
  if (top.filters.length === 0) throw unsupported("条件のない変更");
  return arrange(store.rows(table), top);
}

/** 変更の対象を選ぶ条件だけの送信先 */
function mutationPath(table: Table, params: URLSearchParams) {
  const filters = new URLSearchParams(params);
  for (const name of ["select", "columns"]) filters.delete(name);
  return `${table}?${filters}`;
}

async function update(store: Store, table: Table, params: URLSearchParams, patch: Row) {
  const rows = targets(store, table, params).map((row) => ({
    ...row,
    ...patch,
    ...(HAS_UPDATED_AT.includes(table) && { updated_at: now() }),
  }));
  if (rows.length === 0) return [];
  rows.forEach((row) => checkListName(store, table, row));
  await store.commit({
    changes: rows.map((row) => ({ table, key: rowKey(table, row), row })),
    ops: [
      {
        kind: "rest",
        method: "PATCH",
        path: mutationPath(table, params),
        prefer: "return=minimal",
        body: patch,
      },
    ],
  });
  return rows;
}

async function remove(store: Store, table: Table, params: URLSearchParams) {
  const rows = targets(store, table, params);
  if (rows.length === 0) return [];
  const changes = new Map<string, { table: Table; key: string; row: Row | null }>();
  const visit = (from: Table, row: Row) => {
    const key = rowKey(from, row);
    changes.set(`${from}/${key}`, { table: from, key, row: null });
    if (from === "visits") {
      for (const g of store.rows("goshuin")) {
        const change = `goshuin/${g.id}`;
        if (g.visit_id === row.id && changes.get(change)?.row !== null)
          changes.set(change, {
            table: "goshuin",
            key: g.id as string,
            row: { ...g, visit_id: null },
          });
      }
    }
    for (const [child, column] of CASCADES[from] ?? [])
      for (const r of store.rows(child)) if (r[column] === row.id) visit(child, r);
  };
  rows.forEach((row) => visit(table, row));
  await store.commit({
    changes: [...changes.values()],
    ops: [
      {
        kind: "rest",
        method: "DELETE",
        path: mutationPath(table, params),
        prefer: "return=minimal",
        body: null,
      },
    ],
  });
  return rows;
}

async function rpc(store: Store, name: string, args: Row) {
  const master = await masterIndex();
  if (!master) {
    // 寺社データを保存し終えるまでは、サーバーに聞く
    const response = await restFetch(store.userId, `rpc/${name}`, {
      method: "POST",
      body: JSON.stringify(args),
    });
    return response.json();
  }
  if (name === "search_shrines")
    return searchShrines(store, master, args as Parameters<typeof searchShrines>[2]);
  if (name === "map_shrines")
    return mapShrines(store, master, args as Parameters<typeof mapShrines>[2]);
  throw unsupported(name);
}

/** supabase-js に fetch の代わりとして渡す */
export async function handleRest(store: Store, url: URL, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  const prefer = headers.get("prefer") ?? "";
  const method = init.method ?? "GET";
  const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  const name = url.pathname.split("/rest/v1/")[1];
  const json = (data: unknown, status = 200, extra = {}) =>
    new Response(method === "HEAD" || data === undefined ? null : JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json", ...extra },
    });

  try {
    if (name.startsWith("rpc/")) return json(await rpc(store, name.slice("rpc/".length), body));
    if (!(name in KEYS)) throw unsupported(name);
    const table = name as Table;
    const params = url.searchParams;

    let rows: Row[];
    let total: number | null = null;
    if (method === "GET" || method === "HEAD") {
      const selected = await select(store, table, params);
      rows = selected.rows;
      if (prefer.includes("count=exact")) total = selected.total;
    } else {
      const changed =
        method === "POST"
          ? await insert(
              store,
              table,
              Array.isArray(body) ? body : [body],
              prefer.includes("resolution=ignore-duplicates")
                ? "ignore"
                : prefer.includes("resolution=merge-duplicates")
                  ? "merge"
                  : null,
            )
          : method === "PATCH"
            ? await update(store, table, params, body)
            : await remove(store, table, params);
      if (!prefer.includes("return=representation"))
        return json(undefined, method === "POST" ? 201 : 204);
      rows = (
        await shape(
          store,
          table,
          changed,
          parseSelect(params.get("select") ?? "*"),
          parseModifiers(new URLSearchParams()),
        )
      ).filter(Boolean);
    }

    const range = { "Content-Range": `0-${rows.length}/${total ?? "*"}` };
    if (headers.get("accept")?.includes("vnd.pgrst.object")) {
      if (rows.length === 1) return json(rows[0], 200, range);
      return json(
        {
          code: "PGRST116",
          details: `The result contains ${rows.length} rows`,
          hint: null,
          message: "Cannot coerce the result to a single JSON object",
        },
        406,
      );
    }
    return json(rows, 200, range);
  } catch (error) {
    console.error(error);
    const status =
      error instanceof RestError || error instanceof RejectedError ? error.status : 500;
    // くわしい内容は上で記録しているので、画面には決まった文だけを返す
    const { code, message } =
      error instanceof RestError
        ? error
        : { code: "", message: "データを読み書きできませんでした。" };
    return json({ code, message, details: null, hint: null }, status);
  }
}
