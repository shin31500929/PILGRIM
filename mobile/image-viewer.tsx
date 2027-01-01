import { useEffect, useRef, useState } from "react";

/** iPhone に保存した画像は、別のタブ（Safari）では開けないので、アプリの中で画面いっぱいに表示する */
export function ImageViewer() {
  const ref = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const open = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[target="_blank"]');
      if (!link?.href.startsWith("blob:")) return;
      event.preventDefault();
      setSrc(link.href);
      ref.current?.showModal();
    };
    document.addEventListener("click", open);
    return () => document.removeEventListener("click", open);
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="写真"
      onClick={() => ref.current?.close()}
      onClose={() => setSrc(null)}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none bg-black/90 p-0"
    >
      <div className="flex size-full items-center justify-center">
        {src && (
          // eslint-disable-next-line @next/next/no-img-element -- 端末内の画像
          <img src={src} alt="写真" className="max-h-full max-w-full object-contain" />
        )}
      </div>
      <button
        type="button"
        aria-label="閉じる"
        className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] right-3 flex size-11 items-center justify-center rounded-full bg-black/50 text-2xl leading-none text-white"
      >
        ×
      </button>
    </dialog>
  );
}
