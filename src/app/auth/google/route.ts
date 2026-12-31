import type { NextRequest } from "next/server";
import { APP_CALLBACK_URL, isPilgrimApp } from "@/lib/app-shell";
import { redirectTo } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

/** Google のアカウント選択画面へ送る。初めての人はここから新規登録になる */
export async function POST(request: NextRequest) {
  const proto =
    request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  const origin = `${proto}://${request.headers.get("host")}`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: isPilgrimApp(request.headers.get("user-agent"))
        ? APP_CALLBACK_URL
        : `${origin}/auth/callback`,
      // 毎回アカウントを選べるようにする
      queryParams: { prompt: "select_account" },
    },
  });
  return redirectTo(error ? "/login?error=google" : data.url);
}
