import { type User, createClient as createSupabaseClient } from "@supabase/supabase-js";
import { APP_CALLBACK_URL } from "@/lib/app-shell";
import type { Database } from "@/lib/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { RedirectError } from "../action";
import { localBucket } from "./files";
import { AUTH_STORAGE_KEY, remote } from "./remote";
import { handleRest } from "./rest";
import { setStatus } from "./status";
import { Store } from "./store";
import { firstPull, syncSoon } from "./sync";

/** src/lib/supabase/server.ts の代わり。データは iPhone の中の記録から読み書きする */

const USER_KEY = "pilgrim-user";

/** ログイン中の人。圏外でトークンを更新できなくても使えるよう、自分で控えておく */
export function currentUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function saveUser(user: User) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

let opened: { userId: string; store: Promise<Store> } | null = null;

export function openStore(user: User): Promise<Store> {
  if (opened?.userId !== user.id) {
    opened?.store.then((s) => s.close());
    opened = { userId: user.id, store: Store.open(user) };
  }
  return opened.store;
}

function localClient(store: Store) {
  const { url, key } = getSupabaseEnv();
  const data = createSupabaseClient<Database>(url, key, {
    accessToken: async () => key,
    global: {
      fetch: async (input, init = {}) => {
        const response = await handleRest(store, new URL(String(input)), init);
        if (init.method && !["GET", "HEAD"].includes(init.method)) syncSoon();
        return response;
      },
    },
  });
  return {
    from: data.from.bind(data),
    rpc: data.rpc.bind(data),
    storage: { from: (bucket: string) => localBucket(store, bucket) },
    auth: {
      getUser: async () => ({ data: { user: currentUser() }, error: null }),
      async updateUser({ data: metadata }: { data: Record<string, unknown> }) {
        const user = currentUser()!;
        await store.commit({ ops: [{ kind: "profile", data: metadata }] });
        saveUser({ ...user, user_metadata: { ...user.user_metadata, ...metadata } });
        syncSoon();
        return { data: {}, error: null };
      },
      signOut,
    },
  };
}

let client: { store: Store; value: ReturnType<typeof localClient> } | null = null;

export async function createClient() {
  const user = currentUser();
  if (!user) throw new RedirectError("/login");
  const store = await openStore(user);
  // 初めて使うときは、サーバーの記録を受け取ってから表示する
  if (!store.pulled) await firstPull(store);
  if (client?.store !== store) client = { store, value: localClient(store) };
  return client.value;
}

export async function requireUser() {
  const supabase = await createClient();
  return { supabase, user: currentUser()! };
}

export async function startGoogleSignIn() {
  // この URL への移動を GoogleSignInPlugin.swift が受け取り、システムのブラウザで開く
  const { data } = await remote.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: APP_CALLBACK_URL,
      skipBrowserRedirect: true,
      queryParams: { prompt: "select_account" },
    },
  });
  if (data.url) window.location.assign(data.url);
}

/** Google から戻ってきたとき。次に開く画面を返す */
export async function finishGoogleSignIn(params: URLSearchParams): Promise<string> {
  const code = params.get("code");
  if (!code) return params.get("error") === "access_denied" ? "/login" : "/login?error=google";
  const { data, error } = await remote.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("ログインできませんでした", error);
    return "/login?error=google";
  }
  saveUser(data.session.user);
  setStatus({ needsLogin: false });
  return "/";
}

async function signOut() {
  const user = currentUser();
  const store = user && (await openStore(user));
  const pending = store ? await store.countPending() : 0;
  localStorage.removeItem(USER_KEY);
  await remote.auth.signOut({ scope: "local" }).catch(() => {});
  // 圏外ではサーバーに伝えられず、端末のログインが残ることがある
  localStorage.removeItem(AUTH_STORAGE_KEY);
  opened = null;
  client = null;
  // まだ送っていない記録があれば残しておき、次に同じ人がログインしたときに送る
  if (pending > 0) store?.close();
  else store?.destroy();
  setStatus({ pending: 0, rejected: null, needsLogin: false });
  return { error: null };
}
