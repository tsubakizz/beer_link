// ビールの読み出し。公開のページに出すのは、公開（approved）のビールで、ブルワリーも公開のものだけ。

import { and, asc, avg, count, desc, eq, gt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { ABV_LEVELS, BITTERNESS_LEVELS, findLevel, type BeerConditions, type BeerFilters, type Level } from "#/lib/beer-filters.ts";
import type { Db } from "#/lib/db/client.ts";
import {
  beers,
  beerStyles,
  breweries,
  prefectures,
  reviews,
  users,
  type Beer,
  type BeerStyle,
  type Prefecture,
} from "#/lib/db/schema/index.ts";
import { contains } from "#/lib/db/search.ts";
import { FLAVORS, type FlavorValues } from "#/lib/flavors.ts";
import { ITEMS_PER_PAGE } from "#/lib/pagination.ts";

/** スタイルが一覧にないビールのための入れ物の名前 */
export const OTHER_STYLE_NAME = "その他";

/** カードに出すビール */
export type BeerSummary = {
  id: number;
  name: string;
  shortDescription: string | null;
  description: string | null;
  abv: number | null;
  ibu: number | null;
  imageKey: string | null;
  customStyleText: string | null;
  brewery: { id: number; name: string };
  /** スタイルがない・公開でないなら null */
  style: { id: number; name: string } | null;
};

/** 公開のページに出してよいビール（ブルワリーとつないだうえで使う） */
export const publishedBeer = and(eq(beers.status, "approved"), eq(breweries.status, "approved"));

/** カードに出す形で、ビールを読む。条件に、公開のものだけ、を足す */
export async function selectBeerSummaries(
  db: Db,
  where: SQL | undefined,
  options: { orderBy?: SQL; limit: number; offset?: number },
): Promise<Array<BeerSummary>> {
  return db
    .select({
      id: beers.id,
      name: beers.name,
      shortDescription: beers.shortDescription,
      description: beers.description,
      abv: beers.abv,
      ibu: beers.ibu,
      imageKey: beers.imageKey,
      customStyleText: beers.customStyleText,
      brewery: { id: breweries.id, name: breweries.name },
      style: { id: beerStyles.id, name: beerStyles.name },
    })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .leftJoin(beerStyles, and(eq(beers.styleId, beerStyles.id), eq(beerStyles.status, "approved")))
    .where(and(where, publishedBeer))
    .orderBy(options.orderBy ?? asc(beers.id))
    .limit(options.limit)
    .offset(options.offset ?? 0);
}

/** 数字が、その段階に入っている */
function inLevel(column: AnySQLiteColumn, level: Level): SQL | undefined {
  return and(level.above === null ? undefined : gt(column, level.above), level.upTo === null ? undefined : lte(column, level.upTo));
}

function conditionsOf(filters: BeerConditions): Array<SQL | undefined> {
  const conditions: Array<SQL | undefined> = [];
  if (filters.q) {
    conditions.push(or(contains(beers.name, filters.q), contains(beers.description, filters.q)));
  }
  if (filters.styleId !== null) {
    conditions.push(eq(beers.styleId, filters.styleId));
  }
  if (filters.breweryId !== null) {
    conditions.push(eq(beers.breweryId, filters.breweryId));
  }
  if (filters.prefectureId !== null) {
    conditions.push(eq(breweries.prefectureId, filters.prefectureId));
  }
  const bitterness = findLevel(BITTERNESS_LEVELS, filters.bitterness);
  if (bitterness) {
    conditions.push(inLevel(beers.ibu, bitterness));
  }
  const abv = findLevel(ABV_LEVELS, filters.abv);
  if (abv) {
    conditions.push(inLevel(beers.abv, abv));
  }
  return conditions;
}

/** ビールの一覧。名前の順で、1 ページ分 */
export async function listBeers(db: Db, filters: BeerFilters): Promise<{ beers: Array<BeerSummary>; totalCount: number }> {
  const where = and(...conditionsOf(filters));
  const [total] = await db
    .select({ value: count() })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(and(where, publishedBeer));
  const list = await selectBeerSummaries(db, where, {
    orderBy: asc(beers.name),
    limit: ITEMS_PER_PAGE,
    offset: (filters.page - 1) * ITEMS_PER_PAGE,
  });
  return { beers: list, totalCount: total?.value ?? 0 };
}

export type NamedOption = { id: number; name: string };

/** 絞り込みの選択肢。公開のビールがあるものだけ */
export type BeerFilterOptions = {
  styles: Array<NamedOption>;
  breweries: Array<NamedOption>;
  prefectures: Array<NamedOption>;
  bitterness: Array<Level>;
  abv: Array<Level>;
};

export async function listBeerFilterOptions(db: Db): Promise<BeerFilterOptions> {
  const styles = await db
    .selectDistinct({ id: beerStyles.id, name: beerStyles.name })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .innerJoin(beerStyles, eq(beers.styleId, beerStyles.id))
    .where(and(publishedBeer, eq(beerStyles.status, "approved"), ne(beerStyles.name, OTHER_STYLE_NAME)))
    .orderBy(asc(beerStyles.name));
  const breweryOptions = await db
    .selectDistinct({ id: breweries.id, name: breweries.name })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(publishedBeer)
    .orderBy(asc(breweries.name));
  const prefectureOptions = await db
    .selectDistinct({ id: prefectures.id, name: prefectures.name })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .innerJoin(prefectures, eq(breweries.prefectureId, prefectures.id))
    .where(publishedBeer)
    .orderBy(asc(prefectures.id));

  // 段階ごとに、入るビールがあるか（1 回の問い合わせで、6 つの有無を読む）
  const has = (column: AnySQLiteColumn, level: Level) => sql<number>`coalesce(max(case when ${inLevel(column, level)} then 1 else 0 end), 0)`;
  const flags = Object.fromEntries([
    ...BITTERNESS_LEVELS.map((level) => [`bitterness_${level.value}`, has(beers.ibu, level)] as const),
    ...ABV_LEVELS.map((level) => [`abv_${level.value}`, has(beers.abv, level)] as const),
  ]);
  const [found] = await db.select(flags).from(beers).innerJoin(breweries, eq(beers.breweryId, breweries.id)).where(publishedBeer);

  return {
    styles,
    breweries: breweryOptions,
    prefectures: prefectureOptions,
    bitterness: BITTERNESS_LEVELS.filter((level) => found?.[`bitterness_${level.value}`] === 1),
    abv: ABV_LEVELS.filter((level) => found?.[`abv_${level.value}`] === 1),
  };
}

/** 詳細に並べるレビューの数（新しい順） */
export const BEER_REVIEWS_LIMIT = 20;

export type ReviewSummary = FlavorValues & {
  id: number;
  rating: number;
  comment: string | null;
  imageKey: string | null;
  createdAt: Date;
  user: { id: string; displayName: string | null; profileImageKey: string | null };
};

export type BeerDetail = {
  beer: Beer;
  brewery: { id: number; name: string };
  prefecture: Prefecture | null;
  /** スタイルがない・公開でないなら null */
  style: BeerStyle | null;
  reviewCount: number;
  /** レビューの星の平均。レビューがなければ null */
  averageRating: number | null;
  /** レビューの味の平均（小数 1 桁）。書かれていない味は null */
  averageFlavors: FlavorValues;
  /** 新しい順に、BEER_REVIEWS_LIMIT 件まで */
  reviews: Array<ReviewSummary>;
};

const oneDecimal = (value: string | number | null): number | null => (value === null ? null : Math.round(Number(value) * 10) / 10);

/** ビールの詳細。ない・公開でない・ブルワリーが公開でないなら null */
export async function getBeerDetail(db: Db, id: number): Promise<BeerDetail | null> {
  const [row] = await db
    .select({
      beer: beers,
      brewery: { id: breweries.id, name: breweries.name },
      prefecture: prefectures,
      style: beerStyles,
    })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .leftJoin(prefectures, eq(breweries.prefectureId, prefectures.id))
    .leftJoin(beerStyles, and(eq(beers.styleId, beerStyles.id), eq(beerStyles.status, "approved")))
    .where(and(eq(beers.id, id), publishedBeer))
    .limit(1);
  if (!row) {
    return null;
  }

  const [stats] = await db
    .select({
      count: count(),
      rating: avg(reviews.rating),
      bitterness: avg(reviews.bitterness),
      sweetness: avg(reviews.sweetness),
      body: avg(reviews.body),
      aroma: avg(reviews.aroma),
      sourness: avg(reviews.sourness),
    })
    .from(reviews)
    .where(eq(reviews.beerId, id));

  const latest = await db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      bitterness: reviews.bitterness,
      sweetness: reviews.sweetness,
      body: reviews.body,
      aroma: reviews.aroma,
      sourness: reviews.sourness,
      comment: reviews.comment,
      imageKey: reviews.imageKey,
      createdAt: reviews.createdAt,
      user: { id: users.id, displayName: users.displayName, profileImageKey: users.profileImageKey },
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.userId, users.id))
    .where(eq(reviews.beerId, id))
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
    .limit(BEER_REVIEWS_LIMIT);

  return {
    ...row,
    reviewCount: stats?.count ?? 0,
    averageRating: oneDecimal(stats?.rating ?? null),
    averageFlavors: Object.fromEntries(FLAVORS.map(({ key }) => [key, oneDecimal(stats?.[key] ?? null)])) as FlavorValues,
    reviews: latest,
  };
}

/** 専用の一覧ページ（/beers/style/<番号> など）の見出しに使う名前。公開のものだけ */
export async function getPublishedStyleName(db: Db, id: number): Promise<string | null> {
  const [row] = await db
    .select({ name: beerStyles.name })
    .from(beerStyles)
    .where(and(eq(beerStyles.id, id), eq(beerStyles.status, "approved"), ne(beerStyles.name, OTHER_STYLE_NAME)))
    .limit(1);
  return row?.name ?? null;
}

export async function getPublishedBreweryName(db: Db, id: number): Promise<string | null> {
  const [row] = await db
    .select({ name: breweries.name })
    .from(breweries)
    .where(and(eq(breweries.id, id), eq(breweries.status, "approved")))
    .limit(1);
  return row?.name ?? null;
}
