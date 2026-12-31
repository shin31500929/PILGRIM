import Link from "next/link";
import type { ReactNode } from "react";
import type { ShrineKind } from "@/lib/database.types";
import { SHRINE_KIND_LABELS } from "@/lib/format";
import { ChevronIcon, KindIcon } from "./icons";

/** 寺社の小さな絵。御朱印があればその写真、なければ種別のしるし */
export function ShrineThumb({
  kind,
  imageUrl,
  className = "size-14",
}: {
  kind: ShrineKind;
  imageUrl?: string;
  className?: string;
}) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-stone-100 ${className} ${
        kind === "temple" ? "text-stone-700" : "text-vermilion"
      }`}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage の一時URL
        <img src={imageUrl} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <KindIcon kind={kind} className="size-7" />
      )}
    </span>
  );
}

/** 寺社へのリンクの1行（絵・名前・補足・矢印） */
export function ShrineRow({
  href,
  shrine,
  imageUrl,
  detail,
  aside,
}: {
  href: string;
  shrine: { name: string; kind: ShrineKind; prefecture: string | null };
  imageUrl?: string;
  /** 名前の下の行。なければ「都道府県・種別」 */
  detail?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50">
      <ShrineThumb kind={shrine.kind} imageUrl={imageUrl} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-stone-900">{shrine.name}</span>
        <span className="mt-0.5 block truncate text-sm text-stone-500">
          {detail ??
            [shrine.prefecture, SHRINE_KIND_LABELS[shrine.kind]].filter(Boolean).join("・")}
        </span>
      </span>
      {aside && <span className="shrink-0 text-right text-xs">{aside}</span>}
      <ChevronIcon className="size-5 shrink-0 text-stone-400" />
    </Link>
  );
}
