// Google から帰ってくる所（/api/auth/callback/google）。Better Auth の入り口のうち、外から呼べるのはここだけ。
//
// メールのコードの送信と確認、Google へ進む、ログアウトは、/login・/register・/logout のフォームから、サーバーの中で呼ぶ。
// Better Auth の入り口を全部開けると、ログインの画面に入れた制限（同じ宛先には 1 分あける）を通らずに、
// コードのメールを送らせることができてしまう。

import type { APIRoute } from "astro";
import { authFor, googleEnabled } from "#/lib/auth.ts";

export const GET: APIRoute = ({ params, request }) => {
  if (params.provider !== "google" || !googleEnabled()) {
    return new Response("Not Found", { status: 404 });
  }
  return authFor(request).handler(request);
};
