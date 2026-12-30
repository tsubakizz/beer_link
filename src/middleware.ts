// すべてのリクエストの前に通る。www から www なしへの転送、Access で閉じている所（検証用はサイト全体、本番は管理画面）の入り口、
// ログインしている会員の読み出し（Astro.locals.user）。

import { defineMiddleware } from "astro:middleware";
import { env } from "cloudflare:workers";
import { authenticateAccess, isAdminPath, requiresAccess } from "#/lib/access.ts";
import { sessionUser } from "#/lib/auth.ts";
import { withHeaders } from "#/lib/http.ts";
import { withoutWww } from "#/lib/site.ts";

export const onRequest = defineMiddleware(async (context, next) => {
  const moved = withoutWww(context.url);
  if (moved) {
    return context.redirect(moved, 301);
  }
  const pathname = context.url.pathname;
  const closed = requiresAccess(env.STAGE, pathname);
  const user = closed ? await authenticateAccess(context.request, env) : null;
  if (closed && !user) {
    return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  context.locals.user = await sessionUser(context.request);
  if (!closed || !user) {
    return next();
  }
  const admin = isAdminPath(pathname);
  if (admin) {
    context.locals.adminUser = user;
  }
  const response = await next();
  // 閉じている所は検索に出さない。管理画面は、どこにも残さない
  return withHeaders(response, admin ? { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } : { "X-Robots-Tag": "noindex" });
});
