"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { ChevronIcon } from "./icons";

export type Photo = { id: string; url?: string; thumbnailUrl?: string };

/** 小さい写真を横に並べ、押すと画面いっぱいに表示する。children は写真の前に並べるもの */
export function PhotoStrip({
  photos,
  label,
  children,
}: {
  photos: Photo[];
  /** 写真の説明（例: 「2026.12.29（火）の参拝」） */
  label: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (photos.length === 0 && !children) return null;

  return (
    <>
      <ul className="mt-2 flex flex-wrap gap-2">
        {children}
        {photos.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={`${label}の写真 ${i + 1}枚目を大きく表示`}
              className="block size-16 overflow-hidden rounded-lg bg-stone-100 ring-vermilion/40 hover:ring-2 sm:size-20"
            >
              {p.thumbnailUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage の一時URL
                <img
                  src={p.thumbnailUrl}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover"
                />
              )}
            </button>
          </li>
        ))}
      </ul>
      {open !== null && photos[open] && (
        <Viewer
          photos={photos}
          index={open}
          label={label}
          onMove={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function Viewer({
  photos,
  index,
  label,
  onMove,
  onClose,
}: {
  photos: Photo[];
  index: number;
  label: string;
  onMove: (index: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const photo = photos[index];
  const move = (by: number) => onMove((index + by + photos.length) % photos.length);
  const roundButton =
    "flex size-11 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70";

  return (
    <dialog
      ref={ref}
      aria-label={`${label}の写真`}
      onCancel={onClose}
      onClick={onClose}
      onKeyDown={(ev) => {
        if (photos.length < 2) return;
        if (ev.key === "ArrowLeft") move(-1);
        if (ev.key === "ArrowRight") move(1);
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none bg-black/90 p-0 backdrop:bg-black/60"
    >
      <div className="flex size-full items-center justify-center">
        {photo.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage の一時URL
          <img
            key={photo.id}
            src={photo.url}
            alt={`${label}の写真 ${index + 1}枚目`}
            onClick={(ev) => ev.stopPropagation()}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <p className="text-sm text-white">写真を表示できませんでした。</p>
        )}
      </div>
      <button
        type="button"
        aria-label="閉じる"
        className={`${roundButton} absolute top-[calc(0.75rem+env(safe-area-inset-top))] right-3 text-2xl leading-none`}
      >
        ×
      </button>
      {photos.length > 1 && (
        <div
          onClick={(ev) => ev.stopPropagation()}
          className="absolute inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] mx-auto flex w-fit items-center gap-4 text-sm text-white"
        >
          <button
            type="button"
            aria-label="前の写真"
            onClick={() => move(-1)}
            className={roundButton}
          >
            <ChevronIcon className="size-6 rotate-180" />
          </button>
          <span className="rounded-full bg-black/50 px-3 py-1">
            {index + 1} / {photos.length}
          </span>
          <button
            type="button"
            aria-label="次の写真"
            onClick={() => move(1)}
            className={roundButton}
          >
            <ChevronIcon className="size-6" />
          </button>
        </div>
      )}
    </dialog>
  );
}
