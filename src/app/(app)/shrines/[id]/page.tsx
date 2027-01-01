import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
import { KindIcon, PinIcon } from "@/components/icons";
import { type Photo, PhotoStrip } from "@/components/photo-strip";
import { Scenery } from "@/components/scenery";
import { BackLink, ButtonLink, EmptyState, LinkTabs } from "@/components/ui";
import { ListPicker } from "@/components/list-picker";
import { WishButton } from "@/components/wish-button";
import { faithLabels } from "@/lib/faith";
import { SHRINE_KIND_LABELS, formatDateWithDay } from "@/lib/format";
import { signedImageUrls } from "@/lib/goshuin";
import { requireUser } from "@/lib/supabase/server";
import { photosByVisit } from "@/lib/visit-photos";
import { GoshuinGrid } from "../../goshuin/goshuin-grid";
import { deleteShrine, saveShrineNote } from "../actions";
import { ShrineNoteForm } from "./shrine-note-form";

async function getShrine(id: string) {
  const { supabase, user } = await requireUser();
  // 参拝記録・御朱印・メモ・行きたいは RLS により自分の分だけが返る
  const { data } = await supabase
    .from("shrines")
    .select(
      "*, visits(id, visited_on, notes, visit_photos(id, image_path, thumbnail_path)), goshuin(id, received_on, thumbnail_path, visit_id), shrine_notes(notes), wishlist(shrine_id)",
    )
    .eq("id", id)
    .order("visited_on", { referencedTable: "visits", ascending: false })
    .order("received_on", { referencedTable: "goshuin", ascending: false, nullsFirst: false })
    .order("created_at", { referencedTable: "visits.visit_photos" })
    .maybeSingle();
  if (!data) return null;
  const urls = await signedImageUrls(
    supabase,
    data.goshuin.map((g) => g.thumbnail_path),
  );
  return {
    ...data,
    isMine: data.user_id === user.id,
    myNotes: data.shrine_notes[0]?.notes ?? null,
    wished: data.wishlist.length > 0,
    goshuinCards: data.goshuin.map((g) => ({
      id: g.id,
      received_on: g.received_on,
      visitId: g.visit_id,
      thumbnailUrl: urls.get(g.thumbnail_path),
    })),
  };
}

export async function generateMetadata({ params }: PageProps<"/shrines/[id]">): Promise<Metadata> {
  const shrine = await getShrine((await params).id);
  return { title: shrine?.name ?? "寺社" };
}

export default async function ShrinePage({ params, searchParams }: PageProps<"/shrines/[id]">) {
  const { id } = await params;
  const shrine = await getShrine(id);
  if (!shrine) notFound();

  // どのリストにも入っていなくても、選べるようにすべてのリストを読む
  const { supabase } = await requireUser();
  const { data: lists, error: listsError } = await supabase
    .from("shrine_lists")
    .select("id, name, shrine_list_items(shrine_id)")
    .eq("shrine_list_items.shrine_id", shrine.id)
    .order("created_at");
  if (listsError) throw new Error("リストを読み込めませんでした。");

  const { tab: tabParam } = await searchParams;
  const tab = tabParam === "goshuin" || tabParam === "visits" ? tabParam : "overview";
  const base = `/shrines/${shrine.id}`;
  const photos =
    tab === "visits" ? await photosByVisit((await requireUser()).supabase, shrine.visits) : null;

  const location = [shrine.prefecture, shrine.address].filter(Boolean).join(" ");
  const approximate = shrine.location_precision === "town" || shrine.location_precision === "city";
  const faiths = faithLabels(shrine.kind, shrine.faiths);
  const wikipediaUrl = wikipediaLink(shrine.wikipedia);

  return (
    <div className="space-y-6">
      <div>
        <div className="relative -mx-4 -mt-6 h-44 overflow-hidden sm:mx-0 sm:mt-0 sm:h-56 sm:rounded-xl">
          <Scenery
            palette={shrine.kind === "temple" ? "dusk" : "forest"}
            className="absolute inset-0 size-full"
          />
          <div className="absolute top-3 left-6 rounded-full bg-white/85 pl-3">
            <BackLink href="/shrines" label="探すへ戻る" />
          </div>
          <div className="absolute top-3 right-4 flex gap-2">
            <ListPicker
              key={`lists-${shrine.id}`}
              shrineId={shrine.id}
              shrineName={shrine.name}
              initialLists={lists.map((l) => ({
                id: l.id,
                name: l.name,
                listed: l.shrine_list_items.length > 0,
              }))}
            />
            <WishButton
              key={shrine.id}
              shrineId={shrine.id}
              shrineName={shrine.name}
              initialWished={shrine.wished}
            />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <h1 className="font-serif text-3xl font-semibold text-stone-900">{shrine.name}</h1>
            {shrine.name_kana && <p className="text-sm text-stone-500">{shrine.name_kana}</p>}
            <p className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-medium">
              <KindIcon
                kind={shrine.kind}
                className={`size-3.5 ${shrine.kind === "temple" ? "text-stone-700" : "text-vermilion"}`}
              />
              {SHRINE_KIND_LABELS[shrine.kind]}
            </p>
            {location && (
              <p className="flex items-start gap-1.5 text-sm text-stone-700">
                <PinIcon className="mt-px size-[1.125rem] shrink-0" />
                {location}
              </p>
            )}
          </div>
          {shrine.isMine && (
            <div className="flex gap-2">
              <ButtonLink href={`${base}/edit`} variant="secondary">
                編集
              </ButtonLink>
              <DeleteButton
                action={deleteShrine.bind(null, shrine.id)}
                confirmMessage={`「${shrine.name}」と参拝記録 ${shrine.visits.length} 件、御朱印 ${shrine.goshuin.length} 枚を削除します。よろしいですか？`}
              />
            </div>
          )}
        </div>
      </div>

      <LinkTabs
        label="表示する内容"
        variant="segmented"
        items={[
          { href: base, label: "概要", active: tab === "overview" },
          {
            href: `${base}?tab=goshuin`,
            label: `御朱印（${shrine.goshuin.length}）`,
            active: tab === "goshuin",
          },
          {
            href: `${base}?tab=visits`,
            label: `参拝履歴（${shrine.visits.length}）`,
            active: tab === "visits",
          },
        ]}
      />

      {tab === "overview" && (
        <>
          <section className="space-y-3">
            <dl className="grid gap-x-6 gap-y-3 rounded-xl bg-white p-6 text-sm shadow-sm sm:grid-cols-[8rem_1fr]">
              <dt className="text-stone-500">地図</dt>
              <dd>
                {shrine.latitude !== null && shrine.longitude !== null ? (
                  <>
                    <Link
                      href={`/map?lat=${shrine.latitude}&lng=${shrine.longitude}`}
                      className="text-vermilion underline"
                    >
                      地図で見る
                    </Link>
                    {approximate && (
                      <span className="ml-2 text-xs text-stone-500">
                        （所在地から割り出したおおよその位置です）
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-stone-400">位置不明</span>
                )}
              </dd>
              {faiths.length > 0 && (
                <>
                  <dt className="text-stone-500">{shrine.kind === "temple" ? "宗派" : "系統"}</dt>
                  <dd>
                    {faiths.join("・")}
                    {shrine.kind === "shrine" && (
                      <span className="ml-2 text-xs text-stone-500">（名称から判断しています）</span>
                    )}
                  </dd>
                </>
              )}
              {shrine.website && (
                <>
                  <dt className="text-stone-500">公式サイト</dt>
                  <dd>
                    <ExternalLink href={shrine.website}>{shrine.website}</ExternalLink>
                  </dd>
                </>
              )}
              {wikipediaUrl && (
                <>
                  <dt className="text-stone-500">Wikipedia</dt>
                  <dd>
                    <ExternalLink href={wikipediaUrl}>
                      {shrine.wikipedia!.replace(/^[a-z-]+:/, "")}
                    </ExternalLink>
                  </dd>
                </>
              )}
              {shrine.corporate_number && (
                <>
                  <dt className="text-stone-500">法人番号</dt>
                  <dd>
                    <ExternalLink
                      href={`https://www.houjin-bangou.nta.go.jp/henkorireki-johoto.html?selHouzinNo=${shrine.corporate_number}`}
                    >
                      {shrine.corporate_number}
                    </ExternalLink>
                  </dd>
                </>
              )}
              <dt className="text-stone-500">Webで調べる</dt>
              <dd>
                <ExternalLink
                  href={`https://www.google.com/search?q=${encodeURIComponent(
                    [shrine.name, shrine.prefecture, shrine.city].filter(Boolean).join(" "),
                  )}`}
                >
                  「{shrine.name}」を検索
                </ExternalLink>
              </dd>
            </dl>
            <SourceNote shrine={shrine} />
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-stone-900">自分のメモ</h2>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <ShrineNoteForm
                action={saveShrineNote.bind(null, shrine.id)}
                defaultNotes={shrine.myNotes}
              />
            </div>
          </section>
        </>
      )}

      {tab === "goshuin" && (
        <section aria-label="御朱印" className="space-y-4">
          {shrine.goshuinCards.length === 0 ? (
            <EmptyState>まだ御朱印が保存されていません。</EmptyState>
          ) : (
            <GoshuinGrid items={shrine.goshuinCards} />
          )}
          <ButtonLink href={`${base}/goshuin/new`} variant="secondary" className="w-full">
            ＋ 御朱印を追加
          </ButtonLink>
        </section>
      )}

      {tab === "visits" && (
        <section aria-label="参拝履歴">
          {shrine.visits.length === 0 ? (
            <EmptyState>まだ参拝記録がありません。</EmptyState>
          ) : (
            <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl bg-white shadow-sm">
              {shrine.visits.map((v) => (
                <li key={v.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-medium text-stone-900">
                        {formatDateWithDay(v.visited_on)}
                      </p>
                      {v.notes && (
                        <p className="mt-0.5 whitespace-pre-wrap text-sm text-stone-600">
                          {v.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1 text-sm sm:flex-row sm:gap-4">
                      <Link
                        href={`/shrines/${shrine.id}/goshuin/new?visit=${v.id}`}
                        className="text-stone-500 hover:text-vermilion"
                      >
                        御朱印を追加
                      </Link>
                      <Link
                        href={`/visits/${v.id}/edit`}
                        className="text-stone-500 hover:text-vermilion"
                      >
                        変更・写真を追加
                      </Link>
                    </div>
                  </div>
                  <VisitPhotos
                    label={`${formatDateWithDay(v.visited_on)} の参拝`}
                    photos={photos?.get(v.id) ?? []}
                    goshuin={shrine.goshuinCards.filter((g) => g.visitId === v.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* 下部のタブ列のすぐ上に、いつも見えるように置く */}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10">
        <ButtonLink href={`${base}/visits/new`} className="w-full py-3.5 text-base shadow-lg">
          ＋ 参拝を記録する
        </ButtonLink>
      </div>
    </div>
  );
}

/** 参拝でいただいた御朱印と、参拝の写真 */
function VisitPhotos({
  label,
  photos,
  goshuin,
}: {
  label: string;
  photos: Photo[];
  goshuin: { id: string; thumbnailUrl?: string }[];
}) {
  return (
    <PhotoStrip photos={photos} label={label}>
      {goshuin.length > 0 &&
        goshuin.map((g) => (
          <li key={g.id}>
            <Link
              href={`/goshuin/${g.id}`}
              aria-label={`${label}でいただいた御朱印を見る`}
              className="relative block size-16 overflow-hidden rounded-lg bg-stone-100 ring-vermilion/40 hover:ring-2 sm:size-20"
            >
              {g.thumbnailUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage の一時URL
                <img
                  src={g.thumbnailUrl}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover"
                />
              )}
              <span className="absolute inset-x-0 bottom-0 bg-vermilion/90 text-center text-[0.625rem] leading-4 text-white">
                御朱印
              </span>
            </Link>
          </li>
        ))}
    </PhotoStrip>
  );
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all text-vermilion underline"
    >
      {children}
    </a>
  );
}

/** OSM の wikipedia タグ（例: "ja:明治神宮"）をURLにする */
function wikipediaLink(tag: string | null) {
  const m = tag?.match(/^([a-z-]+):(.+)$/);
  if (!m) return null;
  return `https://${m[1]}.wikipedia.org/wiki/${encodeURIComponent(m[2].replaceAll(" ", "_"))}`;
}

/** 寺社マスタの出典表示（ライセンス上必要） */
function SourceNote({
  shrine,
}: {
  shrine: {
    source: string;
    corporate_number: string | null;
    osm_ref: string | null;
    location_precision: string | null;
  };
}) {
  if (shrine.source !== "dataset") {
    return <p className="text-xs text-stone-500">自分で登録した寺社です。</p>;
  }
  const sources: React.ReactNode[] = [];
  if (shrine.corporate_number) {
    sources.push(
      <span key="nta">
        名称・所在地:{" "}
        <ExternalLink href="https://www.houjin-bangou.nta.go.jp/">
          国税庁法人番号公表サイト
        </ExternalLink>
      </span>,
    );
  }
  if (shrine.osm_ref) {
    sources.push(
      <span key="osm">
        位置など:{" "}
        <ExternalLink href={`https://www.openstreetmap.org/${shrine.osm_ref}`}>
          © OpenStreetMap contributors
        </ExternalLink>
      </span>,
    );
  } else if (shrine.location_precision) {
    sources.push(
      <span key="isj">
        位置:{" "}
        <ExternalLink href="https://nlftp.mlit.go.jp/isj/">国土交通省 位置参照情報</ExternalLink>
        をもとに作成
      </span>,
    );
  }
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
      <span>出典（加工して作成）</span>
      {sources}
    </p>
  );
}
