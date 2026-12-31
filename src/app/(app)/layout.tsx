import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { TabBar } from "@/components/tab-bar";
import { requireUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();

  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/map" className="flex items-center gap-2 font-bold text-stone-900">
            <span aria-hidden className="text-xl text-vermilion">
              ⛩
            </span>
            PILGRIM
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="text-sm text-stone-500 hover:text-stone-800"
              title={user.email ?? undefined}
            >
              ログアウト
            </button>
          </form>
        </div>
      </header>
      {/* 下の余白は、固定したタブ列に内容が隠れないようにするため */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-8 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <TabBar />
    </>
  );
}
