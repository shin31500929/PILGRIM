import { ToriiIcon } from "./icons";

/** 丸いプロフィール画像。画像がなければ鳥居を表示する */
export function Avatar({ url, className = "size-20" }: { url?: string | null; className?: string }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-vermilion/10 text-vermilion ${className}`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage の一時URLか Google の画像
        <img src={url} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
      ) : (
        <ToriiIcon className="size-1/2" />
      )}
    </span>
  );
}
