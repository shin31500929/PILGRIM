"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

/** 寺社を「行きたい」に入れる・外す。保存できたかどうかを返す */
export async function setWished(shrineId: string, wished: boolean): Promise<boolean> {
  const { supabase, user } = await requireUser();
  const { error } = wished
    ? await supabase
        .from("wishlist")
        .upsert(
          { user_id: user.id, shrine_id: shrineId },
          { onConflict: "user_id,shrine_id", ignoreDuplicates: true },
        )
    : await supabase.from("wishlist").delete().eq("shrine_id", shrineId).eq("user_id", user.id);
  if (error) {
    console.error("「行きたい」を保存できませんでした", error);
    return false;
  }

  revalidatePath("/wishlist");
  revalidatePath("/me");
  revalidatePath(`/shrines/${shrineId}`);
  return true;
}
