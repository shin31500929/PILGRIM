import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { MAX_NAME_LENGTH, getProfile } from "@/lib/profile";
import { requireUser } from "@/lib/supabase/server";
import { updateProfile } from "../actions";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "プロフィール設定" };

export default async function EditProfilePage() {
  const { supabase, user } = await requireUser();
  const profile = await getProfile(supabase, user);

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="プロフィール設定" backHref="/me" backLabel="マイページへ戻る" />
      <ProfileForm action={updateProfile} maxNameLength={MAX_NAME_LENGTH} {...profile} />
    </div>
  );
}
