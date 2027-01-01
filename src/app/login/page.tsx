import type { Metadata } from "next";
import { GoogleIcon, ToriiIcon } from "@/components/icons";
import { Scenery } from "@/components/scenery";
import { FormError, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "ログイン" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <main className="relative flex flex-1 items-center justify-center px-4 pt-12 pb-40">
      <Scenery
        palette="mist"
        className="absolute inset-x-0 bottom-0 h-72 w-full [mask-image:linear-gradient(transparent,black_45%)]"
      />
      <div className="relative w-full max-w-sm space-y-6">
        <div className="text-center">
          <ToriiIcon className="mx-auto size-16 text-vermilion" />
          <h1 className="mt-3 font-serif text-3xl font-semibold tracking-[0.2em] text-stone-900">
            PILGRIM
          </h1>
          <p className="mt-3 font-serif text-stone-700">
            参拝の記録を、
            <br />
            あなただけの巡礼コレクションに。
          </p>
        </div>
        {error === "google" && (
          <FormError message="Google でログインできませんでした。もう一度お試しください。" />
        )}
        <form action="/auth/google" method="post" className="space-y-3 pt-4">
          <button type="submit" className={`${buttonClass("secondary")} min-h-12 w-full`}>
            <GoogleIcon className="mr-2 size-5" />
            Google で続行
          </button>
          <p className="text-center text-sm text-stone-600">
            はじめての方もここから登録できます。
          </p>
        </form>
      </div>
    </main>
  );
}
