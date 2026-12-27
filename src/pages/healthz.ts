import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";

/**
 * どこで動いているかと、D1・R2 につながっているかを返す。デプロイしたあとの確認に使う。中身のデータは返さない。
 * つながっていなければ、ここで例外になって 500 が返る
 */
export const GET: APIRoute = async () => {
  const db = await env.DB.prepare("select 1 as ok").first<{ ok: number }>();
  // ないキーを見に行くだけ（バケットにつながっていなければ例外になる）
  await env.MEDIA.head("healthz");

  return Response.json({
    stage: env.STAGE,
    db: db?.ok === 1 ? "ok" : "ng",
    media: "ok",
  });
};
