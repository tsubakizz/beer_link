// お気に入りを付ける・外す（フォームの POST）。済んだら、ビールの詳細へ戻る。

import type { APIRoute } from "astro";
import { isPublishedBeer, toggleFavorite } from "#/lib/db/reviews.ts";
import { loginUrl } from "#/lib/login.ts";
import { positiveId } from "#/lib/query.ts";
import { db } from "#/lib/runtime.ts";

export const POST: APIRoute = async ({ params, locals, redirect }) => {
  const beerId = positiveId(params.id);
  const database = db();
  if (beerId === null || !(await isPublishedBeer(database, beerId))) {
    return new Response("Not Found", { status: 404 });
  }
  const beerPath = `/beers/${beerId}`;
  if (!locals.user) {
    return redirect(loginUrl(beerPath), 303);
  }
  await toggleFavorite(database, locals.user.id, beerId);
  return redirect(beerPath, 303);
};
