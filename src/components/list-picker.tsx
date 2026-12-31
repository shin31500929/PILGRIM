"use client";

import { useId, useRef, useState, useTransition } from "react";
import { createListWithShrine, setListed } from "@/app/(app)/lists/actions";
import { LineIcon } from "./icons";
import { buttonClass, inputClass } from "./ui";

type PickerList = { id: string; name: string; listed: boolean };

/** 寺社を自分のリストに入れる・外すボタンと、その選択画面。その場で新しいリストも作れる */
export function ListPicker({
  shrineId,
  shrineName,
  initialLists,
}: {
  shrineId: string;
  shrineName: string;
  initialLists: PickerList[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [lists, setLists] = useState(initialLists);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const listed = lists.some((l) => l.listed);

  function mark(id: string, value: boolean) {
    setLists((current) => current.map((l) => (l.id === id ? { ...l, listed: value } : l)));
  }

  function toggle(id: string, value: boolean) {
    mark(id, value);
    setError("");
    startTransition(async () => {
      if (await setListed(id, shrineId, value).catch(() => false)) return;
      mark(id, !value);
      setError("保存できませんでした。もう一度お試しください。");
    });
  }

  function create() {
    setError("");
    startTransition(async () => {
      const result = await createListWithShrine(shrineId, name).catch(() => ({
        error: "リストを保存できませんでした。もう一度お試しください。",
      }));
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setLists((current) => [...current, { ...result.list, listed: true }]);
      setName("");
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
        aria-label={`${shrineName}をリストに追加`}
        title="リストに追加"
        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-white/90 px-4 text-sm font-medium shadow-sm ${
          listed ? "text-wish" : "text-stone-700 hover:text-wish"
        }`}
      >
        <LineIcon className="size-5">
          <path d="M4 6.5h16M4 12h9M4 17.5h9M18 11.5v7M14.5 15h7" />
        </LineIcon>
        リスト
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        // 外側を押したら閉じる
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="mx-auto mt-auto mb-0 w-full max-w-md rounded-t-2xl bg-white p-0 text-stone-900 shadow-lg backdrop:bg-ink/40 sm:mb-auto sm:rounded-2xl"
      >
        <div className="space-y-4 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="font-serif text-lg font-semibold">
              リストに追加
            </h2>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="-mr-3 min-h-11 px-3 text-sm font-medium text-vermilion"
            >
              完了
            </button>
          </div>
          {lists.length > 0 && (
            <ul className="max-h-[40vh] divide-y divide-stone-200 overflow-y-auto">
              {lists.map((l) => (
                <li key={l.id}>
                  <label className="flex min-h-12 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={l.listed}
                      disabled={pending}
                      onChange={(e) => toggle(l.id, e.target.checked)}
                      className="size-5 shrink-0 accent-vermilion"
                    />
                    <span className="min-w-0 break-words">{l.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
            className="flex gap-2"
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={30}
              aria-label="新しいリストの名前"
              placeholder="新しいリストの名前"
              className={inputClass}
            />
            <button
              type="submit"
              disabled={pending}
              className={`${buttonClass("primary")} shrink-0`}
            >
              作成
            </button>
          </form>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
