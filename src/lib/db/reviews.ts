// レビューとお気に入りの読み書き。書き込みは、いつも「その会員のもの」に絞る（人のレビューを直せないように）。

import { and, count, desc, eq, inArray } from "drizzle-orm";
import { publishedBeer, selectBeerSummaries, type BeerSummary } from "#/lib/db/beers.ts";
import type { Db } from "#/lib/db/client.ts";
import { beerFavorites, beers, breweries, reviews, type Review } from "#/lib/db/schema/index.ts";
import type { FlavorValues } from "#/lib/flavors.ts";
import type { ReviewInput } from "#/lib/review-form.ts";

/** 公開のビールか（レビューやお気に入りを付けてよいか） */
export async function isPublishedBeer(db: Db, beerId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: beers.id })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(and(eq(beers.id, beerId), publishedBeer))
    .limit(1);
  return !!row;
}

export async function createReview(db: Db, userId: string, beerId: number, input: ReviewInput, imageKey: string | null): Promise<number> {
  const [row] = await db
    .insert(reviews)
    .values({ userId, beerId, ...input, imageKey })
    .returning({ id: reviews.id });
  if (!row) {
    throw new Error("レビューを保存できなかった");
  }
  return row.id;
}

/** その会員の、そのビールへのレビュー。なければ null */
export async function getOwnReview(db: Db, userId: string, beerId: number, reviewId: number): Promise<Review | null> {
  const [row] = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.id, reviewId), eq(reviews.userId, userId), eq(reviews.beerId, beerId)))
    .limit(1);
  return row ?? null;
}

/** 自分のレビューを直す。imageKey を書かなければ、写真はそのまま */
export async function updateOwnReview(db: Db, userId: string, reviewId: number, input: ReviewInput, imageKey?: string | null): Promise<void> {
  await db
    .update(reviews)
    .set({ ...input, ...(imageKey === undefined ? {} : { imageKey }) })
    .where(and(eq(reviews.id, reviewId), eq(reviews.userId, userId)));
}

/** 自分のレビューを消す。消したら、その写真のキーを返す（R2 から消すため） */
export async function deleteOwnReview(db: Db, userId: string, reviewId: number): Promise<{ imageKey: string | null } | null> {
  const [row] = await db
    .delete(reviews)
    .where(and(eq(reviews.id, reviewId), eq(reviews.userId, userId)))
    .returning({ imageKey: reviews.imageKey });
  return row ?? null;
}

/** マイページに出す、自分のレビュー */
export type UserReview = FlavorValues & {
  id: number;
  rating: number;
  comment: string | null;
  createdAt: Date;
  beer: { id: number; name: string; imageKey: string | null };
  breweryName: string;
};

export async function listUserReviews(db: Db, userId: string): Promise<Array<UserReview>> {
  return db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      bitterness: reviews.bitterness,
      sweetness: reviews.sweetness,
      body: reviews.body,
      aroma: reviews.aroma,
      sourness: reviews.sourness,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      beer: { id: beers.id, name: beers.name, imageKey: beers.imageKey },
      breweryName: breweries.name,
    })
    .from(reviews)
    .innerJoin(beers, eq(reviews.beerId, beers.id))
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(eq(reviews.userId, userId))
    .orderBy(desc(reviews.createdAt), desc(reviews.id));
}

export async function isFavorite(db: Db, userId: string, beerId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: beerFavorites.id })
    .from(beerFavorites)
    .where(and(eq(beerFavorites.userId, userId), eq(beerFavorites.beerId, beerId)))
    .limit(1);
  return !!row;
}

/** お気に入りを付ける・外す。付いたら true */
export async function toggleFavorite(db: Db, userId: string, beerId: number): Promise<boolean> {
  const removed = await db
    .delete(beerFavorites)
    .where(and(eq(beerFavorites.userId, userId), eq(beerFavorites.beerId, beerId)))
    .returning({ id: beerFavorites.id });
  if (removed.length > 0) {
    return false;
  }
  await db.insert(beerFavorites).values({ userId, beerId }).onConflictDoNothing();
  return true;
}

/** お気に入りのビール（新しく付けた順）。公開でなくなったものは出さない */
export async function listFavoriteBeers(db: Db, userId: string): Promise<Array<BeerSummary>> {
  const favorites = await db
    .select({ beerId: beerFavorites.beerId })
    .from(beerFavorites)
    .where(eq(beerFavorites.userId, userId))
    .orderBy(desc(beerFavorites.createdAt), desc(beerFavorites.id));
  if (favorites.length === 0) {
    return [];
  }
  const ids = favorites.map((favorite) => favorite.beerId);
  // 番号を並べて渡さず、副問い合わせで絞る（D1 は、1 つの文に渡せる値が 100 個まで）
  const favoriteIds = db.select({ beerId: beerFavorites.beerId }).from(beerFavorites).where(eq(beerFavorites.userId, userId));
  const summaries = await selectBeerSummaries(db, inArray(beers.id, favoriteIds), { limit: ids.length });
  const byId = new Map(summaries.map((beer) => [beer.id, beer]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export async function countUserReviews(db: Db, userId: string): Promise<number> {
  const [row] = await db.select({ value: count() }).from(reviews).where(eq(reviews.userId, userId));
  return row?.value ?? 0;
}
