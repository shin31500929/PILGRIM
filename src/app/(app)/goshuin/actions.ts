"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, isIsoDate, submittedValues, textOrNull } from "@/lib/form-state";
import {
  goshuinPaths,
  parseGoshuinImages,
  removeImages,
  uploadImages,
  uploadNewGoshuin,
} from "@/lib/goshuin";
import type { Supabase } from "@/lib/storage";
import { requireUser } from "@/lib/supabase/server";

function parseDetails(formData: FormData) {
  const fieldErrors: Record<string, string> = {};
  const receivedOn = textOrNull(formData.get("received_on"));
  if (receivedOn && !isIsoDate(receivedOn))
    fieldErrors.received_on = "日付を正しく入力してください。";
  const notes = textOrNull(formData.get("notes"));
  if (notes && notes.length > 2000) fieldErrors.notes = "メモは2000文字以内で入力してください。";
  return { fieldErrors, receivedOn, visitId: textOrNull(formData.get("visit_id")), notes };
}

/** 選んだ参拝記録の日付（受けた日が空欄のときに使う） */
async function visitDate(
  supabase: Supabase,
  shrineId: string,
  visitId: string,
) {
  const { data } = await supabase
    .from("visits")
    .select("visited_on")
    .eq("id", visitId)
    .eq("shrine_id", shrineId)
    .maybeSingle();
  return data?.visited_on ?? null;
}

function revalidateGoshuin(shrineId: string, id?: string) {
  revalidatePath("/goshuin");
  revalidatePath(`/shrines/${shrineId}`);
  if (id) revalidatePath(`/goshuin/${id}`);
}

export async function createGoshuin(
  shrineId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { fieldErrors, receivedOn, visitId, notes } = parseDetails(formData);
  const images = parseGoshuinImages(formData);
  const { image, thumbnail } = images;
  if (images.error) fieldErrors.image = images.error;
  else if (!image || !thumbnail) fieldErrors.image = "写真を選んでください。";
  const values = submittedValues(formData);
  if (Object.keys(fieldErrors).length > 0 || !image || !thumbnail)
    return { fieldErrors, values };

  const { supabase, user } = await requireUser();

  const stored = await uploadNewGoshuin(supabase, user.id, { ...images, image, thumbnail });
  if (!stored)
    return { error: "写真をアップロードできませんでした。もう一度お試しください。", values };

  const { error } = await supabase.from("goshuin").insert({
    ...stored,
    shrine_id: shrineId,
    visit_id: visitId,
    received_on: receivedOn ?? (visitId ? await visitDate(supabase, shrineId, visitId) : null),
    notes,
  });
  if (error) {
    console.error("御朱印を保存できませんでした", error);
    await removeImages(supabase, goshuinPaths(stored));
    return { error: "御朱印を保存できませんでした。もう一度お試しください。", values };
  }

  revalidateGoshuin(shrineId, stored.id);
  redirect(`/goshuin/${stored.id}`);
}

export async function updateGoshuin(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { fieldErrors, receivedOn, visitId, notes } = parseDetails(formData);
  const values = submittedValues(formData);
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const { supabase } = await requireUser();
  const { data: current } = await supabase
    .from("goshuin")
    .select("shrine_id")
    .eq("id", id)
    .maybeSingle();
  if (!current) return { error: "御朱印が見つかりませんでした。", values };

  const { error } = await supabase
    .from("goshuin")
    .update({
      visit_id: visitId,
      received_on:
        receivedOn ?? (visitId ? await visitDate(supabase, current.shrine_id, visitId) : null),
      notes,
    })
    .eq("id", id);
  if (error) {
    console.error("御朱印を更新できませんでした", error);
    return { error: "御朱印を更新できませんでした。もう一度お試しください。", values };
  }

  revalidateGoshuin(current.shrine_id, id);
  redirect(`/goshuin/${id}`);
}

/**
 * 登録済みの写真の切り抜きをやり直す。image が送られなければ元の写真に戻す。
 * currentPath は画面を開いたときに表示していた画像の保存場所
 */
export async function updateGoshuinImage(
  id: string,
  currentPath: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { image, thumbnail, width, height, error: imageError } = parseGoshuinImages(formData);
  if (imageError) return { error: imageError };
  if (!thumbnail) return { error: "画像を受け取れませんでした。もう一度お試しください。" };

  const { supabase, user } = await requireUser();
  const { data: current } = await supabase
    .from("goshuin")
    .select("shrine_id, image_path, thumbnail_path, original_path")
    .eq("id", id)
    .maybeSingle();
  if (!current) return { error: "御朱印が見つかりませんでした。" };
  const changedElsewhere = {
    error: "写真が別の画面で変更されています。ページを開き直してください。",
  };
  if (current.image_path !== currentPath) return changedElsewhere;

  // 切り抜き前の写真。まだ切り抜いていなければ、今の画像がそのまま元の写真になる
  const original = current.original_path ?? current.image_path;

  // 途中で失敗しても今の画像が残るよう、別の名前で保存してから切り替える
  const paths = await uploadImages(
    supabase,
    `${user.id}/${id}_${crypto.randomUUID().slice(0, 8)}`,
    [
      { suffix: "_thumb", file: thumbnail },
      ...(image ? [{ suffix: "", file: image }] : []),
    ],
  );
  if (!paths) return { error: "画像をアップロードできませんでした。もう一度お試しください。" };
  const [thumbnailPath, imagePath = null] = paths;

  const { data: updated, error } = await supabase
    .from("goshuin")
    .update({
      image_path: imagePath ?? original,
      thumbnail_path: thumbnailPath,
      original_path: imagePath ? original : null,
      image_width: width,
      image_height: height,
    })
    .eq("id", id)
    .eq("image_path", currentPath)
    .select("id")
    .maybeSingle();
  if (error || !updated) {
    if (error) console.error("御朱印の画像を更新できませんでした", error);
    await removeImages(supabase, paths);
    return error
      ? { error: "画像を保存できませんでした。もう一度お試しください。" }
      : changedElsewhere;
  }

  // 元の写真は残し、使わなくなった画像だけを消す
  await removeImages(
    supabase,
    [current.image_path, current.thumbnail_path].filter((path) => path !== original),
  );
  revalidateGoshuin(current.shrine_id, id);
  redirect(`/goshuin/${id}`);
}

export async function deleteGoshuin(id: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("goshuin")
    .delete()
    .eq("id", id)
    .select("shrine_id, image_path, thumbnail_path, original_path")
    .maybeSingle();

  if (data) {
    await removeImages(supabase, goshuinPaths(data));
    revalidateGoshuin(data.shrine_id);
  }
  redirect("/goshuin");
}
