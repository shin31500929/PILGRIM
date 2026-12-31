import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";

/** 「行きたい」と自分で作ったリストの切り替え。数が増えたら横に送れる */
export async function ListTabs({ current }: { current: "wishlist" | (string & {}) }) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("shrine_lists")
    .select("id, name")
    .order("created_at");
  if (error) throw new Error("リストを読み込めませんでした。");

  const pill =
    "flex min-h-11 items-center rounded-full border px-4 text-sm whitespace-nowrap font-medium";
  return (
    <nav aria-label="リスト" className="-mx-4 mb-6 overflow-x-auto px-4">
      <ul className="flex w-max gap-2">
        {[
          { id: "wishlist", name: "行きたい", href: "/wishlist" },
          ...data.map((l) => ({ ...l, href: `/lists/${l.id}` })),
        ].map((l) => (
          <li key={l.id}>
            <Link
              href={l.href}
              aria-current={l.id === current ? "page" : undefined}
              className={`${pill} ${
                l.id === current
                  ? "border-ink bg-ink text-white"
                  : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
              }`}
            >
              {l.name}
            </Link>
          </li>
        ))}
        <li>
          <Link
            href="/lists/new"
            className={`${pill} border-dashed border-stone-400 text-vermilion hover:bg-white`}
          >
            ＋ 新しいリスト
          </Link>
        </li>
      </ul>
    </nav>
  );
}
