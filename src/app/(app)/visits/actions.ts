"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, isIsoDate, textOrNull } from "@/lib/form-state";
import { goshuinPaths, parseGoshuinImages, removeImages, uploadNewGoshuin } from "@/lib/goshuin";
import { parseImage } from "@/lib/image-file";
import { MAX_VISIT_PHOTOS } from "@/lib/image-limits";
import { parsePixels } from "@/lib/storage";
import { requireUser } from "@/lib/supabase/server";
import { removeVisitPhotoFiles, uploadVisitPhoto } from "@/lib/visit-photos";

function parseVisitForm(formData: FormData) {
  const fieldErrors: Record<string, string> = {};
  const visitedOn = textOrNull(formData.get("visited_on"));
  if (!isIsoDate(visitedOn)) fieldErrors.visited_on = "参拝日を正しく入力してください。";
  return {
    fieldErrors,
    visitedOn: visitedOn ?? "",
    notes: textOrNull(formData.get("notes")),
  };
}

function revalidateVisit(shrineId: string) {
  revalidatePath(`/shrines/${shrineId}`);
  revalidatePath("/shrines");
  revalidatePath("/visits");
}

/**
 * 参拝を記録する。御朱印の写真が送られていれば、同じ日付の御朱印も一緒に保存する。
 * 電波が悪くて送り直しても二重に登録されないよう、ID は画面側で決めて送る。
 */
export async function createVisit(
  shrineId: string,
  visitId: string,
  formData: FormData,
): Promise<FormState> {
  const { fieldErrors, visitedOn, notes } = parseVisitForm(formData);
  const images = parseGoshuinImages(formData);
  const { image, thumbnail } = images;
  const goshuinNotes = textOrNull(formData.get("goshuin_notes"));
  if (images.error) fieldErrors.image = images.error;
  if (goshuinNotes && goshuinNotes.length > 2000)
    fieldErrors.goshuin_notes = "御朱印のメモは2000文字以内で入力してください。";
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const { supabase, user } = await requireUser();
  const { data: existing, error: readError } = await supabase
    .from("visits")
    .select("id, goshuin(id)")
    .eq("id", visitId)
    .maybeSingle();
  if (readError) {
    console.error("参拝記録を確認できませんでした", readError);
    return { error: "参拝記録を保存できませんでした。もう一度お試しください。" };
  }

  const withGoshuin = image && thumbnail && !existing?.goshuin.length;
  const stored = withGoshuin
    ? await uploadNewGoshuin(supabase, user.id, { ...images, image, thumbnail })
    : null;
  if (withGoshuin && !stored)
    return { error: "御朱印の写真をアップロードできませんでした。もう一度お試しください。" };

  const { error } = existing
    ? await supabase.from("visits").update({ visited_on: visitedOn, notes }).eq("id", visitId)
    : await supabase
        .from("visits")
        .insert({ id: visitId, shrine_id: shrineId, visited_on: visitedOn, notes });
  if (error) {
    console.error("参拝記録を保存できませんでした", error);
    if (stored) await removeImages(supabase, goshuinPaths(stored));
    return { error: "参拝記録を保存できませんでした。もう一度お試しください。" };
  }

  if (stored) {
    const { error: goshuinError } = await supabase.from("goshuin").insert({
      ...stored,
      shrine_id: shrineId,
      visit_id: visitId,
      received_on: visitedOn,
      notes: goshuinNotes,
    });
    if (goshuinError) {
      console.error("御朱印を保存できませんでした", goshuinError);
      await removeImages(supabase, goshuinPaths(stored));
      // 参拝だけが残らないよう、今回作った記録は取り消す
      if (!existing) await supabase.from("visits").delete().eq("id", visitId);
      return { error: "御朱印を保存できませんでした。もう一度お試しください。" };
    }
    revalidatePath("/goshuin");
  }

  revalidateVisit(shrineId);
  return { saved: true };
}

export async function updateVisit(id: string, formData: FormData): Promise<FormState> {
  const { fieldErrors, visitedOn, notes } = parseVisitForm(formData);
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("visits")
    .update({ visited_on: visitedOn, notes })
    .eq("id", id)
    .select("shrine_id")
    .single();
  if (error || !data) return { error: "参拝記録を更新できませんでした。もう一度お試しください。" };

  revalidateVisit(data.shrine_id);
  return { saved: true };
}

/** 参拝の写真を1枚保存する。photoId は画面側で決めた ID（同じ写真を送り直しても増えない） */
export async function addVisitPhoto(
  visitId: string,
  photoId: string,
  formData: FormData,
): Promise<{ error?: string }> {
  const image = parseImage(formData, "image");
  const thumbnail = parseImage(formData, "thumbnail");
  const imageError = image.error ?? thumbnail.error;
  if (imageError) return { error: imageError };
  if (!image.file || !thumbnail.file) return { error: "写真を受け取れませんでした。" };

  const { supabase, user } = await requireUser();
  const { data: visit } = await supabase
    .from("visits")
    .select("shrine_id, visit_photos(id)")
    .eq("id", visitId)
    .maybeSingle();
  if (!visit) return { error: "参拝記録が見つかりませんでした。" };
  if (visit.visit_photos.some((p) => p.id === photoId)) return {};
  if (visit.visit_photos.length >= MAX_VISIT_PHOTOS)
    return { error: `写真は1回の参拝につき${MAX_VISIT_PHOTOS}枚までです。` };

  const paths = await uploadVisitPhoto(supabase, user.id, visitId, image.file, thumbnail.file);
  if (!paths) return { error: "写真をアップロードできませんでした。" };
  const stored = { image_path: paths[0], thumbnail_path: paths[1] };
  const { error } = await supabase.from("visit_photos").insert({
    id: photoId,
    visit_id: visitId,
    ...stored,
    image_width: parsePixels(formData.get("image_width")),
    image_height: parsePixels(formData.get("image_height")),
  });
  if (error) {
    console.error("参拝の写真を保存できませんでした", error);
    await removeVisitPhotoFiles(supabase, [stored]);
    return { error: "写真を保存できませんでした。" };
  }
  revalidateVisit(visit.shrine_id);
  return {};
}

export async function deleteVisitPhoto(id: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("visit_photos")
    .delete()
    .eq("id", id)
    .select("image_path, thumbnail_path, visit:visits(shrine_id)")
    .maybeSingle();
  if (error) {
    console.error("参拝の写真を削除できませんでした", error);
    return { error: "写真を削除できませんでした。" };
  }
  if (data) {
    await removeVisitPhotoFiles(supabase, [data]);
    if (data.visit) revalidateVisit(data.visit.shrine_id);
  }
  return {};
}

export async function deleteVisit(id: string) {
  const { supabase } = await requireUser();
  // 参拝記録を消すと写真の記録も消えるので、先に保存場所を控えておく
  const { data: photos } = await supabase
    .from("visit_photos")
    .select("image_path, thumbnail_path")
    .eq("visit_id", id);
  const { data } = await supabase
    .from("visits")
    .delete()
    .eq("id", id)
    .select("shrine_id")
    .maybeSingle();

  revalidatePath("/shrines");
  revalidatePath("/visits");
  if (data) {
    await removeVisitPhotoFiles(supabase, photos ?? []);
    revalidatePath(`/shrines/${data.shrine_id}`);
    redirect(`/shrines/${data.shrine_id}?tab=visits`);
  }
  redirect("/visits");
}
