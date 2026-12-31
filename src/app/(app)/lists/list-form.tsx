"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { type FormState, initialFormState } from "@/lib/form-state";

export function ListForm({
  action,
  defaultName = "",
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaultName?: string;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form action={formAction} className="space-y-5 rounded-xl bg-white p-6 shadow-sm">
      <Field label="リストの名前" htmlFor="name" error={state.fieldErrors?.name} required>
        <input
          id="name"
          name="name"
          required
          maxLength={30}
          defaultValue={state.values?.name ?? defaultName}
          placeholder="例：春の京都、七福神めぐり"
          aria-invalid={Boolean(state.fieldErrors?.name)}
          aria-describedby={state.fieldErrors?.name ? "name-error" : undefined}
          className={inputClass}
        />
      </Field>
      <SubmitButton>{submitLabel}</SubmitButton>
    </form>
  );
}
