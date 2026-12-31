import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DeleteButton } from "@/components/delete-button";
import { CalendarIcon, NoteIcon, ToriiIcon } from "@/components/icons";
import { ShrineRow } from "@/components/shrine-row";
import { BackLink, ButtonLink } from "@/components/ui";
import { formatDateWithDay } from "@/lib/format";
import { signedImageUrls } from "@/lib/goshuin";
import { requireUser } from "@/lib/supabase/server";
import { deleteGoshuin } from "../actions";

async function getGoshuin(id: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("goshuin")
    .select(
      "id, received_on, notes, image_path, original_path, image_width, image_height, shrine:shrines!inner(id, name, kind, prefecture), visit:visits(id, visited_on)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const urls = await signedImageUrls(
    supabase,
    [data.image_path, data.original_path].filter((path) => path !== null),
  );
  return {
    ...data,
    imageUrl: urls.get(data.image_path),
    originalUrl: data.original_path ? urls.get(data.original_path) : undefined,
  };
}

export async function generateMetadata({ params }: PageProps<"/goshuin/[id]">): Promise<Metadata> {
  const goshuin = await getGoshuin((await params).id);
  return { title: goshuin ? `${goshuin.shrine.name}の御朱印` : "御朱印" };
}

export default async function GoshuinPage({ params }: PageProps<"/goshuin/[id]">) {
  const { id } = await params;
  const goshuin = await getGoshuin(id);
  if (!goshuin) notFound();
  const { shrine, visit } = goshuin;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <BackLink href="/goshuin" label="御朱印の一覧へ戻る" />
          <h1 className="min-w-0 font-serif text-xl font-semibold text-stone-900">
            {shrine.name}
            <span className="ml-1 text-base font-medium text-stone-500">の御朱印</span>
          </h1>
        </div>
        <details className="relative shrink-0">
          <summary
            aria-label="編集・削除"
            className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full hover:bg-stone-100 [&::-webkit-details-marker]:hidden"
          >
            <span aria-hidden className="font-bold tracking-widest">
              …
            </span>
          </summary>
          <div className="absolute right-0 z-10 mt-1 grid w-56 gap-2 rounded-xl border border-stone-200 bg-white p-3 shadow-lg [&_button]:w-full">
            {goshuin.imageUrl && (
              <ButtonLink href={`/goshuin/${goshuin.id}/scan`} variant="secondary">
                切り抜き・向きを直す
              </ButtonLink>
            )}
            <ButtonLink href={`/goshuin/${goshuin.id}/edit`} variant="secondary">
              日付・メモを編集
            </ButtonLink>
            <DeleteButton
              action={deleteGoshuin.bind(null, goshuin.id)}
              confirmMessage="この御朱印と写真を削除します。よろしいですか？"
            />
          </div>
        </details>
      </div>

      <div className="flex flex-col items-center gap-3 rounded-xl bg-white p-4 shadow-sm">
        {goshuin.imageUrl ? (
          <a href={goshuin.imageUrl} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage の一時URL */}
            <img
              src={goshuin.imageUrl}
              alt={`${shrine.name}の御朱印`}
              width={goshuin.image_width ?? undefined}
              height={goshuin.image_height ?? undefined}
              className="max-h-[80vh] w-auto rounded object-contain"
            />
          </a>
        ) : (
          <p className="py-16 text-sm text-stone-500">写真を表示できませんでした。</p>
        )}
        {goshuin.originalUrl && (
          <a
            href={goshuin.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-stone-500 underline hover:text-vermilion"
          >
            元の写真を見る
          </a>
        )}
      </div>

      <div className="divide-y divide-stone-200 overflow-hidden rounded-xl bg-white shadow-sm">
        <ShrineRow href={`/shrines/${shrine.id}`} shrine={shrine} />
        <dl className="divide-y divide-stone-200 text-sm">
          <Detail icon={<CalendarIcon className="size-5" />} label="いただいた日">
            {goshuin.received_on ? (
              formatDateWithDay(goshuin.received_on)
            ) : (
              <span className="text-stone-500">未登録</span>
            )}
          </Detail>
          <Detail icon={<ToriiIcon className="size-5" />} label="参拝記録">
            {visit ? (
              <Link href={`/shrines/${shrine.id}?tab=visits`} className="text-vermilion underline">
                {formatDateWithDay(visit.visited_on)}
              </Link>
            ) : (
              <span className="text-stone-500">紐付けなし</span>
            )}
          </Detail>
          {goshuin.notes && (
            <Detail icon={<NoteIcon className="size-5" />} label="メモ">
              <span className="whitespace-pre-wrap">{goshuin.notes}</span>
            </Detail>
          )}
        </dl>
      </div>
    </div>
  );
}

function Detail({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3 px-4 py-3.5">
      <dt className="flex w-32 shrink-0 items-center gap-2 self-start text-stone-600">
        {icon}
        {label}
      </dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}
