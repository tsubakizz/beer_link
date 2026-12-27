// 会員だけのページ（マイページ、レビューを書く、申請）の共通の決まり。

import type { AstroGlobal } from "astro";
import type { SessionUser } from "#/lib/auth.ts";
import { loginUrl } from "#/lib/login.ts";

/**
 * ログインしている会員を返す。していなければ、ログインの画面への転送を返す（ログインのあと、いまのページに戻る）。
 * 会員のページは、どこにも残さない（Cache-Control）
 */
export function memberOrRedirect(astro: AstroGlobal): SessionUser | Response {
  astro.response.headers.set("Cache-Control", "no-store");
  return astro.locals.user ?? astro.redirect(loginUrl(astro.url.pathname + astro.url.search), 302);
}
