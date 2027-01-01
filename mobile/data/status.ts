import { useSyncExternalStore } from "react";

export type SyncStatus = {
  online: boolean;
  /** まだ送っていない変更の数 */
  pending: number;
  /** サーバーに断られて止まっている変更の説明 */
  rejected: string | null;
  /** ログインの期限が切れていて、入り直すまで送れない */
  needsLogin: boolean;
  /** 寺社データを保存している途中なら、その割合（0〜1） */
  downloading: number | null;
};

let status: SyncStatus = {
  online: navigator.onLine,
  pending: 0,
  rejected: null,
  needsLogin: false,
  downloading: null,
};
const listeners = new Set<() => void>();

export function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}

export function useSyncStatus() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );
}
