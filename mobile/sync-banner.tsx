import { type ReactNode, useState } from "react";
import { discardRejected, sync } from "./data/sync";
import { useSyncStatus } from "./data/status";
import { router, useLocation } from "./router";

/** 圏外のときや、まだ送っていない記録があるときに、画面の一番上で知らせる */
export function SyncBanner() {
  const { online, pending, rejected, needsLogin, downloading } = useSyncStatus();
  const { pathname } = useLocation();
  const [confirming, setConfirming] = useState(false);
  if (pathname === "/login") return null;

  if (rejected)
    return (
      <Banner alert>
        <p>送れない記録があります。記録は iPhone に残っています。（{rejected}）</p>
        {confirming ? (
          <>
            <p className="mt-1 font-medium">
              この変更を取り消しますか？ iPhone に残っている内容も消え、元に戻せません。
            </p>
            <Action
              onClick={() => {
                setConfirming(false);
                void discardRejected();
              }}
            >
              取り消す
            </Action>
            <Action onClick={() => setConfirming(false)}>やめる</Action>
          </>
        ) : (
          <>
            <Action onClick={() => void sync()}>もう一度送る</Action>
            <Action onClick={() => setConfirming(true)}>この変更を取り消す</Action>
          </>
        )}
      </Banner>
    );
  if (needsLogin)
    return (
      <Banner alert>
        ログインの期限が切れました。
        {pending > 0 ? `まだ送っていない変更 ${pending} 件は iPhone に残っています。` : ""}
        <Action onClick={() => void router.push("/login")}>ログインし直す</Action>
      </Banner>
    );
  if (!online)
    return (
      <Banner>
        圏外です。記録は iPhone に保存し、つながったときに送ります。
        {pending > 0 && `（未送信 ${pending} 件）`}
      </Banner>
    );
  if (downloading !== null)
    return (
      <Banner>
        圏外でも探せるよう、全国の寺社を iPhone に保存しています（{Math.floor(downloading * 100)}%）
      </Banner>
    );
  return null;
}

function Banner({ alert = false, children }: { alert?: boolean; children: ReactNode }) {
  return (
    <div
      role={alert ? "alert" : "status"}
      className={`px-4 py-2 text-xs ${alert ? "bg-red-50 text-red-800" : "bg-stone-200 text-stone-800"}`}
    >
      {children}
    </div>
  );
}

function Action({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="mr-4 min-h-11 font-medium underline">
      {children}
    </button>
  );
}
