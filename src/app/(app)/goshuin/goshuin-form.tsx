"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Field, FormError, buttonClass, inputClass } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { type FormState, initialFormState } from "@/lib/form-state";
import { GoshuinPhotoField, useGoshuinPhoto } from "./goshuin-photo-field";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  visits: { id: string; visited_on: string }[];
  /** true なら写真の選択欄を出す（新規登録） */
  withImage?: boolean;
  defaultVisitId?: string | null;
  defaultReceivedOn?: string | null;
  defaultNotes?: string | null;
  submitLabel: string;
  cancelHref: string;
};

export function GoshuinForm({
  action,
  visits,
  withImage = false,
  defaultVisitId,
  defaultReceivedOn,
  defaultNotes,
  submitLabel,
  cancelHref,
}: Props) {
  const [state, formAction, isPending] = useActionState(action, initialFormState);
  const photo = useGoshuinPhoto();
  const [preparing, setPreparing] = useState(false);
  const e = state.fieldErrors ?? {};
  const busy = isPending || preparing || photo.loading;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.delete("photo");
    formData.delete("scan_mode");

    if (withImage) {
      setPreparing(true);
      const ready = await photo.appendTo(formData);
      setPreparing(false);
      if (!ready) return;
    }

    startTransition(() => formAction(formData));
  }

  const values = state.values;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={state.error} />

      {withImage && (
        <GoshuinPhotoField
          photo={photo}
          error={e.image}
          hint="紙の部分を自動で切り抜きます。元の写真も残すので、後からやり直せます。位置情報などの撮影データは保存されません。"
          required
        />
      )}

      <Field
        label="参拝記録"
        htmlFor="visit_id"
        hint={visits.length === 0 ? "この寺社の参拝記録はまだありません。" : undefined}
      >
        <select
          id="visit_id"
          name="visit_id"
          defaultValue={values?.visit_id ?? defaultVisitId ?? ""}
          className={`${inputClass} sm:max-w-xs`}
        >
          <option value="">紐付けない</option>
          {visits.map((v) => (
            <option key={v.id} value={v.id}>
              {formatDate(v.visited_on)} の参拝
            </option>
          ))}
        </select>
      </Field>

      <Field
        label="いただいた日"
        htmlFor="received_on"
        error={e.received_on}
        hint="空欄なら、選んだ参拝記録の参拝日になります。"
      >
        <input
          id="received_on"
          name="received_on"
          type="date"
          defaultValue={values?.received_on ?? defaultReceivedOn ?? ""}
          className={`${inputClass} sm:max-w-xs`}
        />
      </Field>

      <Field label="メモ" htmlFor="goshuin-notes" error={e.notes}>
        <textarea
          id="goshuin-notes"
          name="notes"
          rows={3}
          defaultValue={values?.notes ?? defaultNotes ?? ""}
          placeholder="書き置き・直書き、初穂料、限定の御朱印など"
          className={inputClass}
        />
      </Field>

      <div className="grid auto-cols-fr grid-flow-col gap-3 pt-2">
        <Link href={cancelHref} className={buttonClass("secondary")}>
          キャンセル
        </Link>
        <button type="submit" disabled={busy} className={buttonClass("primary")}>
          {preparing ? "画像を作成中…" : isPending ? "保存中…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
