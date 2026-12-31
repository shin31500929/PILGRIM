import type { NextRequest } from "next/server";
import { redirectTo } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

/** Google から戻ってきたときにセッションを作る */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return redirectTo("/");
  }
  // 自分でキャンセルしたときは、エラーを出さずにログイン画面へ戻す
  return redirectTo(
    searchParams.get("error") === "access_denied" ? "/login" : "/login?error=google",
  );
}
