import { router } from "../router";
import { currentUser, openStore, saveUser } from "./client";
import { masterIndex, masterRows, updateMaster } from "./master";
import { RejectedError, TemporaryError, accessToken, remote, restFetch } from "./remote";
import { fetchShrines } from "./rest";
import { setStatus } from "./status";
import { type Op, type Row, type Store, type Table, KEYS } from "./store";

const PULL_TABLES: Table[] = [
  "visits",
  "goshuin",
  "visit_photos",
  "shrine_notes",
  "wishlist",
  "shrine_lists",
  "shrine_list_items",
  "shrines",
];
const PAGE = 1000;
const FIRST_RETRY = 15_000;
const LAST_RETRY = 10 * 60_000;

// --- 送信 --------------------------------------------------------------------

async function send(store: Store, op: Op) {
  if (op.kind === "rest") {
    await restFetch(store.userId, op.path, {
      method: op.method,
      headers: { Prefer: op.prefer },
      body: op.body === null ? undefined : JSON.stringify(op.body),
    });
    return;
  }
  if (op.kind === "profile") {
    const { error } = await remote.auth.updateUser({ data: op.data });
    if (error) throw storageError(error);
    return;
  }
  const bucket = remote.storage.from(op.bucket);
  if (op.kind === "remove") {
    const { error } = await bucket.remove(op.paths);
    if (error) throw storageError(error);
    return;
  }
  const blob = await store.file(op.bucket, op.path);
  if (!blob) return; // 送る前に消した写真
  const { error } = await bucket.upload(op.path, blob, { contentType: blob.type });
  // 前に送ったときに応答だけを受け取れなかった
  if (error && !/already exists|duplicate/i.test(error.message)) throw storageError(error);
}

function storageError(error: { message: string; status?: number; statusCode?: string | number }) {
  const status = Number(error.status ?? error.statusCode);
  return status >= 400 && status < 500 && ![401, 408, 429].includes(status)
    ? new RejectedError(error.message, status)
    : new TemporaryError(error.message);
}

/** 付けた順に送る。断られた変更があればそこで止め、あとの変更も残しておく */
async function push(store: Store) {
  for (;;) {
    const next = await store.firstOp();
    if (!next) break;
    try {
      await send(store, next.op);
    } catch (error) {
      if (error instanceof RejectedError) setStatus({ rejected: error.message });
      throw error;
    }
    await store.finishOp(next.id);
    setStatus({ rejected: null });
  }
}

/** 断られた変更を取り消して、残りを送る。取り消した記録は、次に受け取ったときに元に戻る */
export async function discardRejected() {
  const user = currentUser();
  if (!user) return;
  const store = await openStore(user);
  const next = await store.firstOp();
  if (next) await store.finishOp(next.id);
  setStatus({ rejected: null });
  void sync();
}

// --- 受信 --------------------------------------------------------------------

async function fetchTable(store: Store, table: Table): Promise<Row[]> {
  const filter = table === "shrines" ? `&user_id=eq.${store.userId}` : "";
  const rows: Row[] = [];
  for (;;) {
    const response = await restFetch(
      store.userId,
      `${table}?select=*${filter}&order=${KEYS[table].join(",")}&limit=${PAGE}&offset=${rows.length}`,
    );
    const page = (await response.json()) as Row[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** サーバーの記録を受け取って置き換える。未送信の変更があるときは、消してしまうので何もしない */
async function pull(store: Store): Promise<boolean> {
  const { version } = store;
  if ((await store.countPending()) > 0) return false;
  const tables = new Map<Table, Row[]>(
    await Promise.all(
      PULL_TABLES.map(async (t): Promise<[Table, Row[]]> => [t, await fetchTable(store, t)]),
    ),
  );

  // 寺社データを保存し終えるまでは、記録から参照している寺社だけを控えておく
  const own = new Set(tables.get("shrines")!.map((s) => s.id));
  const referenced = new Set(
    [...tables.values()].flat().flatMap((r) => (r.shrine_id as string | undefined) ?? []),
  );
  const needed = [...referenced].filter((id) => !own.has(id));
  const inMaster = new Set((await masterRows(needed)).map((r) => r.id));
  const known = store.tables.get("known_shrines")!;
  const missing = needed.filter((id) => !inMaster.has(id));
  const fetched = await fetchShrines(
    store.userId,
    missing.filter((id) => !known.has(id)),
  );
  tables.set("known_shrines", [...known.values()].filter((r) => missing.includes(r.id as string)).concat(fetched));

  if (store.version !== version) return false; // 受信中に記録が変わった。送ってから受け取り直す
  return store.replaceAll(tables);
}

export async function firstPull(store: Store) {
  try {
    await push(store);
    await pull(store);
  } catch (error) {
    console.warn(error);
  }
  if (!store.pulled)
    throw new Error("記録を読み込めませんでした。初めて使うときは、通信できるところで開いてください。");
}

// --- 写真 --------------------------------------------------------------------

/** 圏外でも見られるよう、まだ iPhone にない写真を保存し、使わなくなった写真を消す */
async function syncFiles(store: Store) {
  const { version } = store;
  const wanted = new Set<string>();
  const referenced = new Set<string>();
  const avatar = currentUser()?.user_metadata.avatar_path;
  if (typeof avatar === "string") wanted.add(`goshuin/${avatar}`);
  for (const g of store.rows("goshuin")) {
    wanted.add(`goshuin/${g.thumbnail_path}`).add(`goshuin/${g.image_path}`);
    // 切り抜く前の写真は大きく、めったに見ないので、この iPhone で撮ったものだけを残す
    if (g.original_path) referenced.add(`goshuin/${g.original_path}`);
  }
  for (const p of store.rows("visit_photos"))
    wanted.add(`visit-photos/${p.thumbnail_path}`).add(`visit-photos/${p.image_path}`);

  const saved = new Set(await store.fileKeys());
  const unused = [...saved].filter((k) => !wanted.has(k) && !referenced.has(k));
  const split = (key: string) => {
    const slash = key.indexOf("/");
    return { bucket: key.slice(0, slash), path: key.slice(slash + 1) };
  };
  if (unused.length > 0 && store.version === version && (await store.countPending()) === 0)
    await store.commit({ files: unused.map((k) => ({ ...split(k), blob: null })) });

  for (const key of wanted) {
    if (saved.has(key)) continue;
    if (store.version !== version) return; // 先に新しい変更を送る
    const { bucket, path } = split(key);
    const { data, error } = await remote.storage.from(bucket).download(path);
    if (data) await store.commit({ files: [{ bucket, path, blob: data }] });
    else if (storageError(error!) instanceof TemporaryError) throw error;
  }
}

// --- いつ同期するか ----------------------------------------------------------

let running = false;
let again = false;
let retryDelay = FIRST_RETRY;
let timer: ReturnType<typeof setTimeout> | undefined;

function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), delay);
}

/** 記録を変えたあとに呼ぶ。続けて変えたときはまとめて送る */
export function syncSoon() {
  if (running) again = true;
  else schedule(500);
}

async function syncOnce(): Promise<void> {
  const user = currentUser();
  if (!user) return;
  const store = await openStore(user);
  if (!(await accessToken(user.id))) {
    setStatus({ needsLogin: true });
    return;
  }
  setStatus({ needsLogin: false });
  await push(store);
  const changed = await pull(store);
  const { data } = await remote.auth.getUser();
  const profile = JSON.stringify(currentUser()?.user_metadata);
  // 名前や画像をほかの端末で変えたとき。送信待ちの変更があれば、そちらを優先する
  if (data.user && (await store.countPending()) === 0 && currentUser()?.id === data.user.id)
    saveUser(data.user);
  if (changed || profile !== JSON.stringify(currentUser()?.user_metadata)) await router.refresh();
  const hadMaster = Boolean(await masterIndex());
  // 写真は数が多いことがあるので、先に寺社データを保存する
  await updateMaster(user.id);
  if (!hadMaster) await router.refresh();
  await syncFiles(store);
}

export async function sync() {
  if (running) {
    again = true;
    return;
  }
  if (!navigator.onLine) return;
  running = true;
  again = false;
  clearTimeout(timer);
  try {
    await syncOnce();
    retryDelay = FIRST_RETRY;
  } catch (error) {
    console.warn("同期できませんでした", error);
    // 断られた変更は、送り直しても変わらないので、画面で選んでもらう
    if (!(error instanceof RejectedError)) {
      schedule(retryDelay);
      retryDelay = Math.min(retryDelay * 2, LAST_RETRY);
    }
  } finally {
    running = false;
    if (again) schedule(500);
  }
}

export function startSync() {
  // 容量が足りないときに、iOS が保存した記録を消さないように頼む
  void navigator.storage?.persist?.().catch(() => {});
  window.addEventListener("online", () => {
    setStatus({ online: true });
    void sync();
  });
  window.addEventListener("offline", () => setStatus({ online: false }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void sync();
  });
  void sync();
}
