"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Field, FormError, buttonClass, inputClass } from "@/components/ui";
import { type FormState, initialFormState } from "@/lib/form-state";
import { squareAvatar } from "@/lib/resize-image";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  maxNameLength: number;
  name: string | null;
  avatarUrl: string | null;
  defaultAvatarUrl: string | null;
  hasCustomAvatar: boolean;
};

/** 保存するまでの画像の変更。null なら変更なし */
type AvatarChange = { blob: Blob; url: string } | "reset" | null;

export function ProfileForm({
  action,
  maxNameLength,
  name,
  avatarUrl,
  defaultAvatarUrl,
  hasCustomAvatar,
}: Props) {
  const [state, formAction, isPending] = useActionState(action, initialFormState);
  const [change, setChange] = useState<AvatarChange>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const picked = change && change !== "reset" ? change : null;
  useEffect(() => {
    if (picked) return () => URL.revokeObjectURL(picked.url);
  }, [picked]);

  async function selectFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    // 同じ写真をもう一度選んでも change が起きるようにする
    input.value = "";
    if (!file) return;
    setImageError(null);
    setLoading(true);
    try {
      const blob = await squareAvatar(file);
      setChange({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "写真を読み込めませんでした。");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (picked) formData.set("avatar", picked.blob, "avatar");
    if (change === "reset") formData.set("reset_avatar", "1");
    startTransition(() => formAction(formData));
  }

  const shownUrl = picked ? picked.url : change === "reset" ? defaultAvatarUrl : avatarUrl;
  const avatarError = imageError ?? state.fieldErrors?.avatar;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FormError message={state.error} />

      <div className="flex flex-col items-center gap-4">
        <Avatar url={shownUrl} className="size-28" />
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="プロフィール画像"
          className="hidden"
          onChange={(ev) => selectFile(ev.currentTarget)}
        />
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={loading || isPending}
            onClick={() => fileInput.current?.click()}
            className={buttonClass("secondary")}
          >
            {loading ? "読み込み中…" : "画像を変更"}
          </button>
          {(picked || (hasCustomAvatar && change === null)) && (
            <button
              type="button"
              disabled={loading || isPending}
              onClick={() => {
                setImageError(null);
                setChange(hasCustomAvatar ? "reset" : null);
              }}
              className={buttonClass("secondary")}
            >
              画像を外す
            </button>
          )}
        </div>
        {avatarError && (
          <p role="alert" className="text-sm text-red-700">
            {avatarError}
          </p>
        )}
      </div>

      <Field
        label="ユーザー名"
        htmlFor="name"
        error={state.fieldErrors?.name}
        hint={`${maxNameLength}文字以内`}
      >
        <input
          id="name"
          name="name"
          type="text"
          autoComplete="nickname"
          defaultValue={state.values?.name ?? name ?? ""}
          className={inputClass}
        />
      </Field>

      <div className="grid auto-cols-fr grid-flow-col gap-3">
        <Link href="/me" className={buttonClass("secondary")}>
          キャンセル
        </Link>
        <button type="submit" disabled={loading || isPending} className={buttonClass("primary")}>
          {isPending ? "保存中…" : "保存する"}
        </button>
      </div>
    </form>
  );
}
