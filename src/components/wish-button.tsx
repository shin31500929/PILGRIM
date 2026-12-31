"use client";

import { useState, useTransition } from "react";
import { setWished } from "@/app/(app)/wishlist/actions";
import { BookmarkIcon } from "./icons";

/** 「行きたい」に入れる・外すボタン。押すとすぐ表示を変え、保存できなければ元に戻す */
export function WishButton({
  shrineId,
  shrineName,
  initialWished,
  compact = false,
  onSaved,
}: {
  shrineId: string;
  shrineName: string;
  initialWished: boolean;
  /** しるしだけを表示する（一覧や地図の中で使う） */
  compact?: boolean;
  onSaved?: (wished: boolean) => void;
}) {
  const [wished, setLocalWished] = useState(initialWished);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !wished;
    setLocalWished(next);
    setFailed(false);
    startTransition(async () => {
      const saved = await setWished(shrineId, next).catch(() => false);
      if (saved) {
        onSaved?.(next);
      } else {
        setLocalWished(!next);
        setFailed(true);
      }
    });
  }

  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={wished}
        aria-label={`${shrineName}を「行きたい」に入れる`}
        title="行きたい"
        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm font-medium ${
          wished ? "text-wish" : "text-stone-700 hover:text-wish"
        } ${compact ? "w-11" : "bg-white/90 px-4 shadow-sm"}`}
      >
        <BookmarkIcon filled={wished} className={compact ? "size-6" : "size-5"} />
        {!compact && "行きたい"}
      </button>
      {failed && (
        <span
          role="alert"
          className="absolute top-full right-0 z-10 mt-1 rounded-md bg-red-50 px-2 py-1 text-xs whitespace-nowrap text-red-800 shadow-sm"
        >
          保存できませんでした
        </span>
      )}
    </span>
  );
}
