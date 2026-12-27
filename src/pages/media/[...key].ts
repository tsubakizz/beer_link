// 手元と検証用で、R2 の画像を Worker から配る（本番は R2 の公開用のドメインから直接配るので、ここは使わない）。
// バケットにない画像（本番のデータを写してきたときの画像）は、本番の公開用のドメインへ転送する。
// 道の名前は cloudflare-resources.ts の MEDIA_ROUTE と同じ（tests/unit/cloudflare-resources.test.ts）。

import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { isServableMediaKey, mediaUrl } from "#/lib/media.ts";

export const GET: APIRoute = async ({ params }) => {
  const key = params.key;
  if (env.STAGE === "production" || !isServableMediaKey(key)) {
    return new Response("Not Found", { status: 404 });
  }
  const object = await env.MEDIA.get(key);
  if (object) {
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("ETag", object.httpEtag);
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(object.body, { headers });
  }
  // 本番には MEDIA_FALLBACK_URL がない（cloudflare.config.ts）
  const fallback = (env as Partial<typeof env>).MEDIA_FALLBACK_URL;
  if (fallback) {
    return new Response(null, { status: 302, headers: { Location: mediaUrl(fallback, key) } });
  }
  return new Response("Not Found", { status: 404 });
};
