// トップページに出すもの：登録数、新しいビール、新しいレビュー、ビールの多いスタイル、ブルワリーのある都道府県。
// どれも、公開（approved）のものだけ。

import { and, count, desc, eq, ne } from "drizzle-orm";
import { OTHER_STYLE_NAME, publishedBeer, selectBeerSummaries, type BeerSummary } from "#/lib/db/beers.ts";
import { listBreweryPrefectures } from "#/lib/db/breweries.ts";
import type { Db } from "#/lib/db/client.ts";
import { beers, beerStyles, breweries, reviews, users, type Prefecture } from "#/lib/db/schema/index.ts";

export const HOME_BEERS_LIMIT = 8;
export const HOME_REVIEWS_LIMIT = 3;
export const HOME_STYLES_LIMIT = 8;

export type HomeReview = {
  id: number;
  rating: number;
  comment: string | null;
  createdAt: Date;
  beer: { id: number; name: string };
  user: { displayName: string | null };
};

export type HomeStyle = { id: number; name: string; srmMin: number | null; srmMax: number | null; beerCount: number };

export type HomeContent = {
  counts: { beers: number; breweries: number; styles: number; reviews: number };
  /** 足した日の新しい順 */
  newBeers: Array<BeerSummary>;
  /** 書いた日の新しい順 */
  newReviews: Array<HomeReview>;
  /** ビールの多い順（同じ数なら、番号の順）。ビールのないスタイルは入らない */
  popularStyles: Array<HomeStyle>;
  /** ブルワリーのある都道府県（都道府県コードの順） */
  prefectures: Array<Prefecture>;
};

export async function getHomeContent(db: Db): Promise<HomeContent> {
  const publishedStyle = and(eq(beerStyles.status, "approved"), ne(beerStyles.name, OTHER_STYLE_NAME));
  const beersWithBrewery = () => db.select({ count: count() }).from(beers).innerJoin(breweries, eq(beers.breweryId, breweries.id));

  const [beerCount, breweryCount, styleCount, reviewCount, newBeers, newReviews, styleRows, prefectures] = await Promise.all([
    beersWithBrewery().where(publishedBeer),
    db.select({ count: count() }).from(breweries).where(eq(breweries.status, "approved")),
    db.select({ count: count() }).from(beerStyles).where(publishedStyle),
    db
      .select({ count: count() })
      .from(reviews)
      .innerJoin(beers, eq(reviews.beerId, beers.id))
      .innerJoin(breweries, eq(beers.breweryId, breweries.id))
      .where(publishedBeer),
    selectBeerSummaries(db, undefined, HOME_BEERS_LIMIT, { newestFirst: true }),
    db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        beer: { id: beers.id, name: beers.name },
        user: { displayName: users.displayName },
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.userId, users.id))
      .innerJoin(beers, eq(reviews.beerId, beers.id))
      .innerJoin(breweries, eq(beers.breweryId, breweries.id))
      .where(publishedBeer)
      .orderBy(desc(reviews.createdAt), desc(reviews.id))
      .limit(HOME_REVIEWS_LIMIT),
    db
      .select({ id: beerStyles.id, name: beerStyles.name, srmMin: beerStyles.srmMin, srmMax: beerStyles.srmMax, beerCount: count() })
      .from(beerStyles)
      .innerJoin(beers, eq(beers.styleId, beerStyles.id))
      .innerJoin(breweries, eq(beers.breweryId, breweries.id))
      .where(and(publishedStyle, publishedBeer))
      .groupBy(beerStyles.id)
      .orderBy(desc(count()), beerStyles.id)
      .limit(HOME_STYLES_LIMIT),
    listBreweryPrefectures(db),
  ]);

  return {
    counts: {
      beers: beerCount[0]?.count ?? 0,
      breweries: breweryCount[0]?.count ?? 0,
      styles: styleCount[0]?.count ?? 0,
      reviews: reviewCount[0]?.count ?? 0,
    },
    newBeers,
    newReviews,
    popularStyles: styleRows,
    prefectures,
  };
}
