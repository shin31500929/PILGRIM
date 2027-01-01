import { type ComponentType, type ReactNode, createElement, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { NotFoundError, RedirectError } from "./action";
import { resolveAsync } from "./render";

type PageModule = {
  default: (props: {
    params: Promise<Record<string, string>>;
    searchParams: Promise<Record<string, string | string[]>>;
  }) => ReactNode | Promise<ReactNode>;
};
type Layout = (props: { children: ReactNode }) => Promise<ReactNode>;

// 画面はサイト（src/app）のものをそのまま使う
const pages = import.meta.glob<PageModule>("../src/app/**/page.tsx", { eager: true });
const layouts = import.meta.glob<{ default: Layout }>("../src/app/*/layout.tsx", { eager: true });
const notFounds = import.meta.glob<{ default: ComponentType }>("../src/app/**/not-found.tsx", {
  eager: true,
});

const ROOT = "../src/app/";
const routes = Object.entries(pages)
  .map(([file, page]) => {
    const dir = file.slice(ROOT.length, -"page.tsx".length);
    const group = dir.match(/^\([^)]*\)\//)?.[0] ?? "";
    const segments = dir.split("/").filter((s) => s && !s.startsWith("("));
    return {
      segments,
      page,
      layout: layouts[`${ROOT}${group}layout.tsx`]?.default,
      notFound: notFounds[`${ROOT}${dir}not-found.tsx`]?.default,
    };
  })
  // /shrines/new を /shrines/[id] より先に探す
  .sort((a, b) => a.segments.join("/").split("[").length - b.segments.join("/").split("[").length);

function matchRoute(pathname: string) {
  const parts = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  for (const route of routes) {
    if (route.segments.length !== parts.length) continue;
    const params: Record<string, string> = {};
    const matches = route.segments.every((s, i) => {
      if (!s.startsWith("[")) return s === parts[i];
      params[s.slice(1, -1)] = parts[i];
      return true;
    });
    if (matches) return { ...route, params };
  }
}

function Missing() {
  return <p className="py-16 text-center text-stone-600">ページが見つかりませんでした。</p>;
}

async function renderPage(url: URL): Promise<ReactNode> {
  const route = matchRoute(url.pathname);
  if (!route) return <Missing />;
  const searchParams: Record<string, string | string[]> = {};
  for (const name of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(name);
    searchParams[name] = values.length > 1 ? values : values[0];
  }
  let content: ReactNode;
  try {
    content = await resolveAsync(
      await route.page.default({
        params: Promise.resolve(route.params),
        searchParams: Promise.resolve(searchParams),
      }),
    );
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    content = createElement(route.notFound ?? Missing);
  }
  return route.layout ? resolveAsync(await route.layout({ children: content })) : content;
}

type Location = { pathname: string; search: string };
type Screen = {
  /** 履歴の1件ごとの番号。変わると画面を作り直す */
  key: string;
  /** 読み込んだ URL（pushState だけで変えた ?step= などは含まない） */
  url: string;
  content: ReactNode;
  error?: unknown;
  location: Location;
};

let screen: Screen | null = null;
let latest = 0;
const listeners = new Set<() => void>();
const scrolls = new Map<string, number>();
const nativePush = window.history.pushState.bind(window.history);
const nativeReplace = window.history.replaceState.bind(window.history);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useScreen() {
  return useSyncExternalStore(subscribe, () => screen);
}

const START: Location = { pathname: "/", search: "" };
export function useLocation() {
  return useSyncExternalStore(subscribe, () => screen?.location ?? START);
}

function show(next: Screen) {
  screen = next;
  flushSync(() => listeners.forEach((l) => l()));
}

async function load(href: string): Promise<{ url: URL; content: ReactNode; error?: unknown }> {
  let url = new URL(href, window.location.origin);
  for (let i = 0; i < 5; i++) {
    try {
      return { url, content: await renderPage(url) };
    } catch (error) {
      if (!(error instanceof RedirectError)) {
        console.error(error);
        return { url, content: null, error };
      }
      url = new URL(error.url, window.location.origin);
    }
  }
  throw new Error("画面の移動が繰り返されています。");
}

async function open(href: string, how: "push" | "replace" | "restore", restoreKey?: string) {
  const id = ++latest;
  const { url, content, error } = await load(href);
  if (id !== latest) return; // 読み込んでいる間に、別の画面へ移った
  if (screen) scrolls.set(screen.key, window.scrollY);
  const key = restoreKey ?? crypto.randomUUID();
  const path = url.pathname + url.search;
  if (how === "push") nativePush({ key }, "", path);
  else nativeReplace({ key }, "", path);
  show({ key, url: path, content, error, location: { pathname: url.pathname, search: url.search } });
  window.scrollTo(0, how === "restore" ? (scrolls.get(key) ?? 0) : 0);
}

export const router = {
  push: (href: string) => open(href, "push"),
  replace: (href: string) => open(href, "replace"),
  back: () => window.history.back(),
  /** 入力中の内容を残したまま、今の画面のデータだけを読み直す */
  async refresh() {
    if (!screen) return;
    const { key, url } = screen;
    const id = latest;
    const next = await load(url);
    if (id !== latest || screen?.key !== key) return;
    const path = next.url.pathname + next.url.search;
    if (path !== url) return open(path, "replace");
    if (!next.error) show({ ...screen, content: next.content, error: undefined });
  },
};

export function startRouter(href: string) {
  window.history.scrollRestoration = "manual";
  // Next.js と同じく、pushState だけなら画面はそのままで URL だけを変える
  const shallow =
    (native: typeof nativePush): typeof nativePush =>
    (_data, unused, url) => {
      native({ key: screen?.key }, unused, url);
      updateLocation();
    };
  window.history.pushState = shallow(nativePush);
  window.history.replaceState = shallow(nativeReplace);
  window.addEventListener("popstate", (event) => {
    const key = (event.state as { key?: string } | null)?.key;
    if (key && key === screen?.key) return updateLocation();
    void open(window.location.pathname + window.location.search, "restore", key);
  });
  return open(href, "replace");
}

function updateLocation() {
  if (!screen) return;
  const { pathname, search } = window.location;
  show({ ...screen, location: { pathname, search } });
}
