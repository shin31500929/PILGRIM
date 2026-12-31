"use client";

import { useActionState } from "react";
import { GoogleIcon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Field, FormError, buttonClass, inputClass } from "@/components/ui";
import { initialFormState } from "@/lib/form-state";
import { signIn } from "./actions";

export function LoginForm() {
  const [state, formAction] = useActionState(signIn, initialFormState);

  return (
    <div className="space-y-6 rounded-xl bg-white p-6 shadow-sm">
      <form action="/auth/google" method="post" className="space-y-3">
        <button type="submit" className={`${buttonClass("secondary")} min-h-12 w-full`}>
          <GoogleIcon className="mr-2 size-5" />
          Google で続行
        </button>
        <p className="text-center text-sm text-stone-600">
          はじめての方もここから登録できます。
        </p>
      </form>

      <div className="flex items-center gap-3 text-xs text-stone-500">
        <span className="h-px flex-1 bg-stone-300" />
        登録済みのメールアドレスでログイン
        <span className="h-px flex-1 bg-stone-300" />
      </div>

      <form action={formAction} className="space-y-4">
        <FormError message={state.error} />
        <Field label="メールアドレス" htmlFor="email">
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.values?.email}
            className={inputClass}
          />
        </Field>
        <Field label="パスワード" htmlFor="password">
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className={inputClass}
          />
        </Field>
        <div className="flex flex-col pt-2">
          <SubmitButton pendingText="ログイン中…">ログイン</SubmitButton>
        </div>
      </form>
    </div>
  );
}
