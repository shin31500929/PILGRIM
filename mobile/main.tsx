import "./app.css";
import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import AppError from "@/app/(app)/error";
import { GET as shrinesInBounds } from "@/app/api/shrines/in-bounds/route";
import { newId } from "@/lib/new-id";
import { finishGoogleSignIn, startGoogleSignIn } from "./data/client";
import { startSync } from "./data/sync";
import { router, startRouter, useScreen } from "./router";
import { ImageViewer } from "./image-viewer";
import { SyncBanner } from "./sync-banner";

document.documentElement.dataset.pilgrimApp = "";
// https 以外では crypto.randomUUID がないことがある
crypto.randomUUID ??= newId as typeof crypto.randomUUID;

// 地図の API も、サーバーの代わりにアプリの中で答える
const nativeFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  if (typeof input === "string" && input.startsWith("/api/shrines/in-bounds")) {
    const nextUrl = new URL(input, window.location.origin);
    return shrinesInBounds({ nextUrl } as unknown as Parameters<typeof shrinesInBounds>[0]);
  }
  return nativeFetch(input, init);
};

// 送信先が URL のフォーム（検索と Google ログイン）も、ページを読み込み直さずに処理する
document.addEventListener("submit", (event) => {
  const form = event.target as HTMLFormElement;
  const action = form.getAttribute("action");
  if (event.defaultPrevented || !action?.startsWith("/")) return;
  event.preventDefault();
  if (action === "/auth/google") return void startGoogleSignIn();
  const query = new URLSearchParams(
    [...new FormData(form)].filter((e): e is [string, string] => typeof e[1] === "string"),
  );
  void router.push(`${action}?${query}`);
});

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? <ErrorScreen error={this.state.error} /> : this.props.children;
  }
}

function ErrorScreen({ error }: { error: unknown }) {
  const reload = () => void router.replace(window.location.pathname + window.location.search);
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-6">
      <AppError
        error={error instanceof Error ? error : new Error("エラーが発生しました。")}
        reset={reload}
      />
    </main>
  );
}

function App() {
  const screen = useScreen();
  if (!screen) return null;
  return (
    <>
      <SyncBanner />
      <ErrorBoundary key={screen.key}>
        {screen.error ? <ErrorScreen error={screen.error} /> : screen.content}
      </ErrorBoundary>
      <ImageViewer />
    </>
  );
}

async function start() {
  createRoot(document.getElementById("root")!).render(<App />);
  const { pathname, search } = window.location;
  await startRouter(
    pathname === "/auth/callback"
      ? await finishGoogleSignIn(new URLSearchParams(search))
      : pathname + search,
  );
  startSync();
}

void start();
