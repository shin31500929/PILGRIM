"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Photo } from "@/components/photo-strip";
import { ChevronIcon } from "@/components/icons";
import { Field, FormError, buttonClass, inputClass } from "@/components/ui";
import type { FormState } from "@/lib/form-state";
import {
  MAX_VISIT_PHOTOS,
  THUMBNAIL_MAX_EDGE,
  THUMBNAIL_TARGET_BYTES,
  VISIT_PHOTO_MAX_EDGE,
  VISIT_PHOTO_TARGET_BYTES,
} from "@/lib/image-limits";
import { newId } from "@/lib/new-id";
import { type ResizedImage, decode, resize } from "@/lib/resize-image";
import { GoshuinPhotoField, useGoshuinPhoto } from "../goshuin/goshuin-photo-field";
import { addVisitPhoto, createVisit, deleteVisitPhoto, updateVisit } from "./actions";

type NewPhoto = { id: string; image: ResizedImage; thumbnail: ResizedImage; previewUrl: string };

type Props = {
  shrineId: string;
  /** 画面の見出し。御朱印の画面では、代わりに「御朱印を追加」を出す */
  header: ReactNode;
  /** 入力欄の上に出す寺社の情報 */
  summary?: ReactNode;
  /** 編集する参拝記録。なければ新しく記録する（御朱印も一緒に保存できる） */
  visit?: { id: string; visited_on: string; notes: string | null; photos: Photo[] };
  defaultDate: string;
  cancelHref: string;
};

async function prepare(file: File): Promise<NewPhoto> {
  const bitmap = await decode(file);
  try {
    const image = await resize(bitmap, VISIT_PHOTO_MAX_EDGE, VISIT_PHOTO_TARGET_BYTES);
    const thumbnail = await resize(bitmap, THUMBNAIL_MAX_EDGE, THUMBNAIL_TARGET_BYTES);
    return { id: newId(), image, thumbnail, previewUrl: URL.createObjectURL(thumbnail.blob) };
  } finally {
    bitmap.close();
  }
}

export function VisitForm({ shrineId, header, summary, visit, defaultDate, cancelHref }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // 端末の「戻る」でも参拝の入力に戻れるよう、御朱印の画面は URL で切り替える。
  // 読み込み直すと入力が消えるので、そのときは参拝の入力から始める
  const [opened, setOpened] = useState(false);
  const goshuin = useGoshuinPhoto();
  const [state, setState] = useState<FormState>({});
  /** 保存の進み具合。null なら保存中ではない */
  const [progress, setProgress] = useState<string | null>(null);
  const [newPhotos, setNewPhotos] = useState<NewPhoto[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  /** 参拝記録と御朱印は保存できたが、写真が残っているとき true */
  const [created, setCreated] = useState(false);
  /** 御朱印を外したとき、写真の選択欄を作り直すための番号 */
  const [goshuinKey, setGoshuinKey] = useState(0);
  const newVisitId = useRef<string | null>(null);
  const previewUrls = useRef<string[]>([]);
  const e = state.fieldErrors ?? {};
  const onGoshuin = !visit && !created && opened && searchParams.get("step") === "goshuin";

  function openGoshuin() {
    setOpened(true);
    window.history.pushState(null, "", "?step=goshuin");
    window.scrollTo(0, 0);
  }

  function removeGoshuin() {
    goshuin.select(null);
    setGoshuinKey((k) => k + 1);
    window.history.back();
  }

  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const savedPhotos = (visit?.photos ?? []).filter((p) => !removedIds.includes(p.id));
  // 保存の途中で画面が更新されると、送り終えた写真が両方に入ることがある
  const pendingPhotos = newPhotos.filter((p) => !savedPhotos.some((s) => s.id === p.id));
  const room = MAX_VISIT_PHOTOS - savedPhotos.length - pendingPhotos.length;
  const busy = progress !== null || loadingPhotos || goshuin.loading;

  async function addFiles(files: File[]) {
    setPhotoError(
      files.length > room ? `写真は1回の参拝につき${MAX_VISIT_PHOTOS}枚までです。` : null,
    );
    setLoadingPhotos(true);
    // スマホのメモリを使いすぎないよう1枚ずつ縮小する
    for (const file of files.slice(0, room)) {
      try {
        const photo = await prepare(file);
        previewUrls.current.push(photo.previewUrl);
        setNewPhotos((prev) => [...prev, photo]);
      } catch (err) {
        setPhotoError(err instanceof Error ? err.message : "写真を読み込めませんでした。");
      }
    }
    setLoadingPhotos(false);
  }

  /** 保存できたら true。できなかったときは、入力内容を残したままエラーを表示する */
  async function save(form: HTMLFormElement): Promise<boolean> {
    const formData = new FormData(form);
    formData.delete("photo");
    formData.delete("scan_mode");
    if (goshuin.source && !created) {
      setProgress("画像を作成中…");
      if (!(await goshuin.appendTo(formData))) return false;
    }

    let visitSaved = false;
    try {
      setProgress("保存中…");
      const visitId = visit?.id ?? (newVisitId.current ??= newId());
      const result = visit
        ? await updateVisit(visitId, formData)
        : await createVisit(shrineId, visitId, formData);
      if (!result?.saved) {
        setState(result ?? {});
        return false;
      }
      visitSaved = true;
      if (!visit) setCreated(true);

      for (const id of removedIds) {
        const { error } = await deleteVisitPhoto(id);
        if (error) {
          setState({ error: `${error}もう一度「保存する」を押してください。` });
          return false;
        }
      }
      for (const [i, photo] of pendingPhotos.entries()) {
        setProgress(`写真を保存中…（${i + 1}/${pendingPhotos.length}）`);
        const data = new FormData();
        data.set("image", photo.image.blob, "image");
        data.set("thumbnail", photo.thumbnail.blob, "thumbnail");
        data.set("image_width", String(photo.image.width));
        data.set("image_height", String(photo.image.height));
        const { error } = await addVisitPhoto(visitId, photo.id, data);
        if (error) {
          setState({
            error: `参拝記録は保存しましたが、残っている写真を保存できませんでした。${error}もう一度「保存する」を押してください。`,
          });
          return false;
        }
        setNewPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      }
      return true;
    } catch (err) {
      console.error(err);
      setState({
        error: visitSaved
          ? "参拝記録は保存しましたが、途中で通信が切れました。電波のよい場所で、もう一度「保存する」を押してください。"
          : "通信できませんでした。入力した内容は残っています。電波のよい場所で、もう一度「保存する」を押してください。",
      });
      return false;
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setState({});
    if (await save(event.currentTarget)) {
      // 画面が切り替わるまで、ボタンは「保存中…」のままにする
      setProgress("保存中…");
      router.push(`/shrines/${shrineId}?tab=visits`);
    } else {
      setProgress(null);
    }
  }

  return (
    <>
      {onGoshuin ? (
        <div className="mb-6 flex items-center gap-1">
          <button
            type="button"
            aria-label="参拝の入力へ戻る"
            onClick={() => window.history.back()}
            className="-ml-3 flex size-11 shrink-0 items-center justify-center rounded-full text-stone-900 hover:bg-stone-100"
          >
            <ChevronIcon className="size-6 rotate-180" />
          </button>
          <h1 className="font-serif text-2xl font-semibold text-stone-900">御朱印を追加</h1>
        </div>
      ) : (
        header
      )}
      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl bg-white p-6 shadow-sm">
        {/* 行き来しても入力が消えないよう、使わない側は隠すだけにする */}
        <div hidden={onGoshuin} className="space-y-4">
          {summary}
          <Field label="参拝日" htmlFor="visited_on" error={e.visited_on} required>
            <input
              id="visited_on"
              name="visited_on"
              type="date"
              required
              defaultValue={visit?.visited_on ?? defaultDate}
              className={`${inputClass} sm:max-w-xs`}
            />
          </Field>
          <Field label="メモ" htmlFor="visit-notes">
            <textarea
              id="visit-notes"
              name="notes"
              rows={3}
              defaultValue={visit?.notes ?? ""}
              placeholder="天気、一緒に行った人、印象に残ったことなど"
              className={inputClass}
            />
          </Field>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-stone-700">参拝の写真</legend>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {savedPhotos.map((p, i) => (
                <PhotoTile
                  key={p.id}
                  src={p.thumbnailUrl}
                  label={`保存済みの写真 ${i + 1}枚目`}
                  disabled={busy}
                  onRemove={() => setRemovedIds((prev) => [...prev, p.id])}
                />
              ))}
              {pendingPhotos.map((p, i) => (
                <PhotoTile
                  key={p.id}
                  src={p.previewUrl}
                  label={`追加する写真 ${i + 1}枚目`}
                  disabled={busy}
                  onRemove={() => setNewPhotos((prev) => prev.filter((n) => n.id !== p.id))}
                />
              ))}
              {room > 0 && (
                <li>
                  <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-stone-400 text-center text-sm text-stone-600 focus-within:ring-2 focus-within:ring-vermilion/50 hover:bg-stone-50 has-disabled:cursor-default has-disabled:opacity-60">
                    <span aria-hidden className="text-2xl leading-none">
                      ＋
                    </span>
                    {loadingPhotos ? "読み込み中…" : "写真を追加"}
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      disabled={busy}
                      className="sr-only"
                      onChange={(ev) => {
                        const files = [...(ev.target.files ?? [])];
                        // 同じ写真をもう一度選べるようにする
                        ev.target.value = "";
                        if (files.length > 0) addFiles(files);
                      }}
                    />
                  </label>
                </li>
              )}
            </ul>
            {photoError && (
              <p role="alert" className="text-sm text-red-700">
                {photoError}
              </p>
            )}
            <p className="text-xs text-stone-500">
              {removedIds.length > 0
                ? "外した写真は「保存する」を押すと削除されます。"
                : `境内などの写真を${MAX_VISIT_PHOTOS}枚まで残せます。`}
            </p>
          </fieldset>

          {!visit && !created && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-stone-700">御朱印</p>
              <button
                type="button"
                disabled={busy}
                onClick={(ev) => {
                  // 参拝日が空のまま進むと、次の画面で保存できない理由が見えなくなる
                  if (ev.currentTarget.form?.reportValidity()) openGoshuin();
                }}
                className={`${buttonClass("secondary")} w-full`}
              >
                {goshuin.source ? "✓ 追加済み（確認・変更する）" : "＋ 御朱印を追加する"}
              </button>
              {(goshuin.error ?? e.image ?? e.goshuin_notes) && (
                <p role="alert" className="text-sm text-red-700">
                  {goshuin.error ?? e.image ?? e.goshuin_notes}
                </p>
              )}
            </div>
          )}
        </div>

        {!visit && !created && (
          <div hidden={!onGoshuin} className="space-y-4">
            <GoshuinPhotoField
              key={goshuinKey}
              photo={goshuin}
              error={e.image}
              hint="紙の部分を自動で切り抜きます。日付は参拝日と同じになります。"
            />
            {goshuin.source && (
              <>
                <Field label="御朱印のメモ" htmlFor="goshuin-notes" error={e.goshuin_notes}>
                  <textarea
                    id="goshuin-notes"
                    name="goshuin_notes"
                    rows={2}
                    maxLength={2000}
                    placeholder="書き置き・直書き、初穂料、限定の御朱印など"
                    className={inputClass}
                  />
                </Field>
                <button
                  type="button"
                  disabled={busy}
                  onClick={removeGoshuin}
                  className="py-2 text-sm text-stone-600 underline hover:text-vermilion"
                >
                  御朱印を付けずに戻る
                </button>
              </>
            )}
          </div>
        )}

        {/* 縦に長い画面でも気づけるよう、保存ボタンのすぐ上に出す */}
        <FormError message={state.error} />
        <div className="grid auto-cols-fr grid-flow-col gap-3 pt-2">
          {onGoshuin ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => window.history.back()}
              className={buttonClass("secondary")}
            >
              戻る
            </button>
          ) : (
            <Link href={cancelHref} className={buttonClass("secondary")}>
              キャンセル
            </Link>
          )}
          <button
            type="submit"
            disabled={busy || (onGoshuin && !goshuin.source)}
            className={buttonClass("primary")}
          >
            {progress ?? "保存する"}
          </button>
        </div>
      </form>
    </>
  );
}

function PhotoTile({
  src,
  label,
  disabled,
  onRemove,
}: {
  src?: string;
  label: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <li className="relative aspect-square overflow-hidden rounded-lg bg-stone-100">
      {/* eslint-disable-next-line @next/next/no-img-element -- 端末内の画像か Supabase Storage の一時URL */}
      {src && <img src={src} alt={label} className="size-full object-cover" />}
      <button
        type="button"
        disabled={disabled}
        onClick={onRemove}
        aria-label={`${label}を外す`}
        className="absolute top-0 right-0 flex size-11 items-start justify-end p-1 disabled:opacity-60"
      >
        <span
          aria-hidden
          className="flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
        >
          ×
        </span>
      </button>
    </li>
  );
}
