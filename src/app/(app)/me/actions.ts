"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, submittedValues, textOrNull } from "@/lib/form-state";
import { GOSHUIN_BUCKET, removeImages } from "@/lib/goshuin";
import { IMAGE_TYPES, parseImage } from "@/lib/image-file";
import { MAX_NAME_LENGTH, type ProfileMetadata, avatarPath } from "@/lib/profile";
import { requireUser } from "@/lib/supabase/server";

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const fieldErrors: Record<string, string> = {};
  const name = textOrNull(formData.get("name"));
  if (name && [...name].length > MAX_NAME_LENGTH)
    fieldErrors.name = `ユーザー名は${MAX_NAME_LENGTH}文字以内で入力してください。`;
  const { file, error: imageError } = parseImage(formData, "avatar");
  if (imageError) fieldErrors.avatar = imageError;
  const values = submittedValues(formData);
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const { supabase, user } = await requireUser();
  const current = avatarPath(user);

  // 途中で失敗しても今の画像が残るよう、別の名前で保存してから切り替える
  let next = formData.get("reset_avatar") === "1" ? null : current;
  if (file) {
    next = `${user.id}/avatar_${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}`;
    const { error } = await supabase.storage
      .from(GOSHUIN_BUCKET)
      .upload(next, file, { contentType: file.type });
    if (error) {
      console.error("プロフィール画像をアップロードできませんでした", error);
      return { error: "画像をアップロードできませんでした。もう一度お試しください。", values };
    }
  }

  const data: ProfileMetadata = { display_name: name, avatar_path: next };
  const { error } = await supabase.auth.updateUser({ data });
  if (error) {
    console.error("プロフィールを保存できませんでした", error);
    if (file && next) await removeImages(supabase, [next]);
    return { error: "プロフィールを保存できませんでした。もう一度お試しください。", values };
  }

  if (current && current !== next) await removeImages(supabase, [current]);
  revalidatePath("/me");
  revalidatePath("/me/edit");
  redirect("/me");
}
