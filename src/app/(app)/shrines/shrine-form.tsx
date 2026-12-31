"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Field, FormError, buttonClass, inputClass } from "@/components/ui";
import type { Shrine } from "@/lib/database.types";
import { type FormState, initialFormState } from "@/lib/form-state";
import { PREFECTURES, SHRINE_KIND_LABELS } from "@/lib/format";
import { LocationPicker } from "./location-picker";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  shrine?: Shrine;
  /** 新しく登録するときの初期値（検索した名前など） */
  defaults?: { name: string; prefecture: string };
  cancelHref: string;
  submitLabel: string;
};

export function ShrineForm({ action, shrine, defaults, cancelHref, submitLabel }: Props) {
  const [state, formAction] = useActionState(action, initialFormState);
  const e = state.fieldErrors ?? {};
  // エラーで戻ってきたときは送信した値を、そうでなければ保存済みの値を初期値にする
  const v = (key: keyof Shrine) =>
    state.values?.[key] ??
    shrine?.[key]?.toString() ??
    (key === "name" || key === "prefecture" ? defaults?.[key] : undefined) ??
    "";
  const [prefecture, setPrefecture] = useState<(typeof PREFECTURES)[number] | "">(
    () => PREFECTURES.find((p) => p === v("prefecture")) ?? "",
  );
  const initialPosition =
    shrine && shrine.latitude !== null && shrine.longitude !== null
      ? { lat: shrine.latitude, lng: shrine.longitude }
      : null;

  return (
    <form action={formAction} className="space-y-5 rounded-xl bg-white p-6 shadow-sm">
      <FormError message={state.error} />

      <Field label="名称" htmlFor="name" error={e.name} required>
        <input
          id="name"
          name="name"
          required
          maxLength={200}
          defaultValue={v("name")}
          placeholder="例：伏見稲荷大社"
          className={inputClass}
          aria-invalid={Boolean(e.name)}
        />
      </Field>

      <fieldset className="space-y-1">
        <legend className="text-sm font-medium text-stone-700">種別</legend>
        <div className="flex gap-4 pt-1">
          {Object.entries(SHRINE_KIND_LABELS).map(([value, label]) => (
            <label key={value} className="flex items-center gap-1.5 text-stone-800">
              <input
                type="radio"
                name="kind"
                value={value}
                defaultChecked={(v("kind") || "shrine") === value}
                className="accent-vermilion"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-[12rem_1fr]">
        <Field label="都道府県" htmlFor="prefecture">
          <select
            id="prefecture"
            name="prefecture"
            // select は form リセット時に新しい defaultValue を反映しないため key で作り直す
            key={v("prefecture")}
            defaultValue={v("prefecture")}
            onChange={(ev) => setPrefecture(PREFECTURES.find((p) => p === ev.target.value) ?? "")}
            className={inputClass}
          >
            <option value="">選択しない</option>
            {PREFECTURES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="住所" htmlFor="address">
          <input
            id="address"
            name="address"
            defaultValue={v("address")}
            placeholder="例：京都市伏見区深草藪之内町68"
            className={inputClass}
          />
        </Field>
      </div>

      <LocationPicker
        initial={initialPosition}
        prefecture={prefecture}
        error={e.latitude ?? e.longitude}
      />

      <Field label="Webサイト" htmlFor="website" error={e.website}>
        <input
          id="website"
          name="website"
          type="url"
          defaultValue={v("website")}
          placeholder="https://"
          className={inputClass}
        />
      </Field>

      <div className="grid auto-cols-fr grid-flow-col gap-3 pt-2">
        <Link href={cancelHref} className={buttonClass("secondary")}>
          キャンセル
        </Link>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
