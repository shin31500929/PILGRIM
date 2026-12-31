import type { Metadata } from "next";
import { ToriiIcon } from "@/components/icons";
import { Scenery } from "@/components/scenery";
import { LoginForm } from "./login-form";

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
        {error === "confirm" && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
            メールの確認に失敗しました。もう一度お試しください。
          </p>
        )}
        <LoginForm />
      </div>
    </main>
  );
}
