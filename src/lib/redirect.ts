/**
 * Route Handler からの移動。相対パスのまま返すので、IP アドレスや Mac の名前で開いていても
 * 同じ接続先に戻れる（request.nextUrl は localhost になることがある）。
 */
export function redirectTo(location: string) {
  return new Response(null, { status: 303, headers: { Location: location } });
}
