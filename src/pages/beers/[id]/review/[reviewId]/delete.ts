// 自分のレビューを消す（フォームの POST）。済んだら、来た所（ビールの詳細か、マイページ）へ戻る。

import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { deleteOwnReview } from "#/lib/db/reviews.ts";
import { loginUrl } from "#/lib/login.ts";
import { positiveId } from "#/lib/query.ts";
import { db } from "#/lib/runtime.ts";

export const POST: APIRoute = async ({ params, request, locals, redirect }) => {
  const beerId = positiveId(params.id);
  const reviewId = positiveId(params.reviewId);
  if (beerId === null || reviewId === null) {
    return new Response("Not Found", { status: 404 });
  }
  const beerPath = `/beers/${beerId}`;
  if (!locals.user) {
    return redirect(loginUrl(beerPath), 303);
  }
  const deleted = await deleteOwnReview(db(), locals.user.id, reviewId);
  if (deleted?.imageKey) {
    await env.MEDIA.delete(deleted.imageKey);
  }
  const form = await request.formData();
  return redirect(form.get("back") === "mypage" ? "/mypage" : beerPath, 303);
};
