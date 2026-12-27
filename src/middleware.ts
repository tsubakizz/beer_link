// すべてのリクエストの前に通る。Access で閉じている所（検証用はサイト全体、本番は管理画面）の入り口。

import { defineMiddleware } from "astro:middleware";
import { env } from "cloudflare:workers";
import { authenticateAccess, isAdminPath, requiresAccess } from "#/lib/access.ts";
import { withHeaders } from "#/lib/http.ts";

export const onRequest = defineMiddleware(async (context, next) => {
  const pathname = context.url.pathname;
  if (!requiresAccess(env.STAGE, pathname)) {
    return next();
  }
  const user = await authenticateAccess(context.request, env);
  if (!user) {
    return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  const admin = isAdminPath(pathname);
  if (admin) {
    context.locals.adminUser = user;
  }
  const response = await next();
  // 閉じている所は検索に出さない。管理画面は、どこにも残さない
  return withHeaders(response, admin ? { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } : { "X-Robots-Tag": "noindex" });
});
