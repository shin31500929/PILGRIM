import type { ReactNode } from "react";
import type { ShrineKind } from "@/lib/database.types";

/** 鳥居（24×24 の塗りつぶし）。地図のピンでも同じ形を使う */
export const TORII_PATH =
  "M1.5 3.2c3.3 1 6.9 1.4 10.5 1.4s7.2-.4 10.5-1.4l-.7 3c-1 .3-2 .5-3 .7l.2 2.9h1.7v2h-1.6l.8 9.2h-2.7l-.6-9.2H7.4l-.6 9.2H4.1l.8-9.2H3.3v-2H5l.2-2.9c-1-.2-2-.4-3-.7l-.7-3Zm6.3 4-.2 2.6h3.3V7.4c-1 0-2.1-.1-3.1-.2Zm5.3.2v2.4h3.3l-.2-2.6c-1 .1-2.1.2-3.1.2Z";

/** お堂。穴があるので fill-rule は evenodd にする */
export const TEMPLE_PATH =
  "M12 1.5c.5 1.7 1.3 2.7 3 3.6 1.6.9 3.3 1.3 5 1.3-.6 1.4-1.6 2.2-3 2.5v1.9c1.7.8 3.5 1.2 5.5 1.2-.7 1.6-1.9 2.5-3.5 2.8V20h1.5v2h-17v-2H5v-5.2c-1.6-.3-2.8-1.2-3.5-2.8 2 0 3.8-.4 5.5-1.2V8.9c-1.4-.3-2.4-1.1-3-2.5 1.7 0 3.4-.4 5-1.3 1.7-.9 2.5-1.9 3-3.6ZM9 9v1.8h6V9H9Zm-2 6v5h2.5v-5H7Zm4.5 0v5h1v-5h-1Zm3 0v5H17v-5h-2.5Z";

type IconProps = { className?: string };

export function ToriiIcon({ className = "size-6" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`fill-current ${className}`}>
      <path fillRule="evenodd" d={TORII_PATH} />
    </svg>
  );
}

export function TempleIcon({ className = "size-6" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`fill-current ${className}`}>
      <path fillRule="evenodd" d={TEMPLE_PATH} />
    </svg>
  );
}

/** Google のロゴ。ブランドの決まりで色と形は変えない */
export function GoogleIcon({ className = "size-6" }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/** 神社は鳥居、寺院はお堂 */
export function KindIcon({ kind, className }: IconProps & { kind: ShrineKind }) {
  return kind === "temple" ? (
    <TempleIcon className={className} />
  ) : (
    <ToriiIcon className={className} />
  );
}

export function LineIcon({
  className = "size-6",
  strokeWidth = 1.6,
  children,
}: IconProps & { strokeWidth?: number; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`fill-none stroke-current ${className}`}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** 右向きの山形。左向きは rotate-180 を付ける */
export function ChevronIcon({ className }: IconProps) {
  return (
    <LineIcon className={className}>
      <path d="m9 5 7 7-7 7" />
    </LineIcon>
  );
}

export function PinIcon({ className }: IconProps) {
  return (
    <LineIcon className={className}>
      <path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </LineIcon>
  );
}

/** 「行きたい」のしるし（24×24）。地図のピンでも同じ形を使う */
export const BOOKMARK_PATH = "M6.5 3.5h11v17L12 16.2 6.5 20.5z";

export function BookmarkIcon({ className, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <LineIcon className={className}>
      <path d={BOOKMARK_PATH} className={filled ? "fill-current" : undefined} />
    </LineIcon>
  );
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <LineIcon className={className}>
      <rect x="4" y="5" width="16" height="16" rx="2" />
      <path d="M4 10h16M8 3v4M16 3v4" />
    </LineIcon>
  );
}

export function NoteIcon({ className }: IconProps) {
  return (
    <LineIcon className={className}>
      <path d="M6 3h9l4 4v14H6zM9.5 11h6M9.5 15h6" />
    </LineIcon>
  );
}
