"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, submittedValues, textOrNull } from "@/lib/form-state";
import { requireUser } from "@/lib/supabase/server";

const MAX_NAME_LENGTH = 30;
const DUPLICATE_ERROR = "同じ名前のリストがあります。";

function nameError(name: string | null) {
  if (!name) return "リストの名前を入力してください。";
  if (name.length > MAX_NAME_LENGTH)
    return `リストの名前は${MAX_NAME_LENGTH}文字以内で入力してください。`;
  if (name === "行きたい") return DUPLICATE_ERROR; // 最初からあるリスト
}

function saveError(error: { code: string }) {
  return error.code === "23505"
    ? DUPLICATE_ERROR
    : "リストを保存できませんでした。もう一度お試しください。";
}

/** リストを作って、そのリストを開く */
export async function createList(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = textOrNull(formData.get("name"));
  const invalid = nameError(name);
  if (!name || invalid)
    return { fieldErrors: { name: invalid ?? "" }, values: submittedValues(formData) };

  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("shrine_lists").insert({ name }).select("id").single();
  if (error) return { fieldErrors: { name: saveError(error) }, values: submittedValues(formData) };

  revalidatePath("/", "layout");
  redirect(`/lists/${data.id}`);
}

/** 寺社のページから、リストを作ってその寺社を入れる */
export async function createListWithShrine(
  shrineId: string,
  rawName: string,
): Promise<{ list: { id: string; name: string } } | { error: string }> {
  const name = textOrNull(rawName);
  const invalid = nameError(name);
  if (!name || invalid) return { error: invalid ?? "" };

  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("shrine_lists")
    .insert({ name })
    .select("id, name")
    .single();
  if (error) return { error: saveError(error) };

  const item = await supabase
    .from("shrine_list_items")
    .insert({ list_id: data.id, shrine_id: shrineId });
  if (item.error) {
    // 空のリストだけが残らないようにする
    await supabase.from("shrine_lists").delete().eq("id", data.id);
    return { error: saveError(item.error) };
  }

  revalidatePath("/", "layout");
  return { list: data };
}

export async function renameList(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const name = textOrNull(formData.get("name"));
  const invalid = nameError(name);
  if (!name || invalid)
    return { fieldErrors: { name: invalid ?? "" }, values: submittedValues(formData) };

  const { supabase } = await requireUser();
  const { error } = await supabase.from("shrine_lists").update({ name }).eq("id", id);
  if (error) return { fieldErrors: { name: saveError(error) }, values: submittedValues(formData) };

  revalidatePath("/", "layout");
  redirect(`/lists/${id}`);
}

/** リストを削除する。中の寺社の記録は消えない */
export async function deleteList(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("shrine_lists").delete().eq("id", id);
  if (error) throw new Error("リストを削除できませんでした。");
  revalidatePath("/", "layout");
  redirect("/wishlist");
}

/** 寺社をリストに入れる・外す。保存できたかどうかを返す */
export async function setListed(
  listId: string,
  shrineId: string,
  listed: boolean,
): Promise<boolean> {
  const { supabase } = await requireUser();
  const { error } = listed
    ? await supabase
        .from("shrine_list_items")
        .upsert(
          { list_id: listId, shrine_id: shrineId },
          { onConflict: "list_id,shrine_id", ignoreDuplicates: true },
        )
    : await supabase
        .from("shrine_list_items")
        .delete()
        .eq("list_id", listId)
        .eq("shrine_id", shrineId);
  if (error) {
    console.error("リストを保存できませんでした", error);
    return false;
  }
  revalidatePath("/", "layout");
  return true;
}
