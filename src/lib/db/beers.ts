// ビールの読み出し。公開のページに出すのは、公開（approved）のビールで、ブルワリーも公開のものだけ。

import { and, asc, avg, count, desc, eq, gt, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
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
  type Availability,
  type Beer,
  type BeerStyle,
  type OperatingStatus,
  type Prefecture,
} from "#/lib/db/schema/index.ts";
import { contains, nameContains } from "#/lib/db/search.ts";
import { FLAVORS, type FlavorValues } from "#/lib/flavors.ts";
import { followingOf, inOrderOf, pageIds, sortByName } from "#/lib/name-order.ts";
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
  /** 提供の別（定番・季節・限定・終売）。分からなければ null */
  availability: Availability | null;
  brewery: { id: number; name: string };
  /** スタイルがない・公開でないなら null */
  /** 色（SRM）は、画像のないときのグラスの絵に使う */
  style: { id: number; name: string; srmMin: number | null; srmMax: number | null } | null;
};

/** 公開のページに出してよいビール（ブルワリーとつないだうえで使う） */
export const publishedBeer = and(eq(beers.status, "approved"), eq(breweries.status, "approved"));

/** カードに出す形で、ビールを読む（番号の順で、limit 件まで。newestFirst なら、足した日の新しい順）。条件に、公開のものだけ、を足す */
export async function selectBeerSummaries(
  db: Db,
  where: SQL | undefined,
  limit: number,
  { newestFirst = false }: { newestFirst?: boolean } = {},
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
      availability: beers.availability,
      brewery: { id: breweries.id, name: breweries.name },
      style: { id: beerStyles.id, name: beerStyles.name, srmMin: beerStyles.srmMin, srmMax: beerStyles.srmMax },
    })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .leftJoin(beerStyles, and(eq(beers.styleId, beerStyles.id), eq(beerStyles.status, "approved")))
    .where(and(where, publishedBeer))
    .orderBy(...(newestFirst ? [desc(beers.createdAt), desc(beers.id)] : [asc(beers.id)]))
    .limit(limit);
}

/** ビールの並べ方。名前の順か、数字（度数・IBU）の小さい順 */
export type BeerOrder = "name" | "abv" | "ibu";

/** 数字の小さい順。数字のないものは最後 */
function byNumber(a: number | null, b: number | null): number {
  if (a === null || b === null) {
    return Number(a === null) - Number(b === null);
  }
  return a - b;
}

/**
 * 条件に合う公開のビールを、並べたうえで、1 ページ分読む。条件に合う数も返す。
 * 並べるのは Worker の側（読み方は src/lib/name-order.ts の頭）。数字の順のときも、同じ数字どうしは名前の順
 */
export async function selectBeerPage(
  db: Db,
  where: SQL | undefined,
  options: { order?: BeerOrder; page?: number; perPage: number },
): Promise<{ beers: Array<BeerSummary>; totalCount: number }> {
  const keys = await db
    .select({ id: beers.id, name: beers.name, nameKana: beers.nameKana, abv: beers.abv, ibu: beers.ibu })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(and(where, publishedBeer))
    .orderBy(asc(beers.id));
  const sorted = sortByName(keys);
  const order = options.order ?? "name";
  if (order !== "name") {
    // sort は、同じ順位のものの並びを変えない（名前の順が残る）
    sorted.sort((a, b) => byNumber(a[order], b[order]));
  }
  const ids = pageIds(sorted, options.page ?? 1, options.perPage);
  const list = ids.length > 0 ? await selectBeerSummaries(db, inArray(beers.id, ids), ids.length) : [];
  return { beers: inOrderOf(ids, list), totalCount: keys.length };
}

/** 数字が、その段階に入っている */
function inLevel(column: AnySQLiteColumn, level: Level): SQL | undefined {
  return and(level.above === null ? undefined : gt(column, level.above), level.upTo === null ? undefined : lte(column, level.upTo));
}

function conditionsOf(filters: BeerConditions): Array<SQL | undefined> {
  const conditions: Array<SQL | undefined> = [];
  if (filters.q) {
    // 名前・読み・英語での名前・紹介文に含むもの
    conditions.push(or(nameContains(beers, filters.q), contains(beers.description, filters.q)));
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

/**
 * ビールの一覧。1 ページ分。並べ方を渡さなければ、名前の順。
 * 度数の段階のページは度数の小さい順、苦味の段階のページは IBU の小さい順で出す（旧版と同じ）
 */
export async function listBeers(
  db: Db,
  filters: BeerFilters,
  order: BeerOrder = "name",
): Promise<{ beers: Array<BeerSummary>; totalCount: number }> {
  return selectBeerPage(db, and(...conditionsOf(filters)), { order, page: filters.page, perPage: ITEMS_PER_PAGE });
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

/** スタイルとブルワリーは名前の順、都道府県は都道府県コードの順 */
export async function listBeerFilterOptions(db: Db): Promise<BeerFilterOptions> {
  const styles = await db
    .selectDistinct({ id: beerStyles.id, name: beerStyles.name })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .innerJoin(beerStyles, eq(beers.styleId, beerStyles.id))
    .where(and(publishedBeer, eq(beerStyles.status, "approved"), ne(beerStyles.name, OTHER_STYLE_NAME)))
    .orderBy(asc(beerStyles.id));
  const breweryOptions = await db
    .selectDistinct({ id: breweries.id, name: breweries.name, nameKana: breweries.nameKana })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(publishedBeer)
    .orderBy(asc(breweries.id));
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
    styles: sortByName(styles),
    breweries: sortByName(breweryOptions).map(({ id, name }) => ({ id, name })),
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
  brewery: { id: number; name: string; shortDescription: string | null; operatingStatus: OperatingStatus };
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
      brewery: {
        id: breweries.id,
        name: breweries.name,
        shortDescription: breweries.shortDescription,
        operatingStatus: breweries.operatingStatus,
      },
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

/** 詳細に並べる「ほかのビール」の数 */
export const RELATED_BEERS_LIMIT = 4;

/** 条件に合う公開のビールを、名前の順で、この番号の次から数件読む */
async function selectFollowingBeers(db: Db, where: SQL | undefined, id: number): Promise<Array<BeerSummary>> {
  const keys = await db
    .select({ id: beers.id, name: beers.name, nameKana: beers.nameKana })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(and(where, publishedBeer))
    .orderBy(asc(beers.id));
  const ids = followingOf(sortByName(keys), id)
    .slice(0, RELATED_BEERS_LIMIT)
    .map((row) => row.id);
  return ids.length > 0 ? inOrderOf(ids, await selectBeerSummaries(db, inArray(beers.id, ids), ids.length)) : [];
}

export type RelatedBeers = {
  /** 同じブルワリーの、ほかのビール */
  sameBrewery: Array<BeerSummary>;
  /** 同じスタイルの、ほかのブルワリーのビール。スタイルがない・「その他」なら空 */
  sameStyle: Array<BeerSummary>;
};

/** 詳細の下に並べる、ほかのビール。それぞれ RELATED_BEERS_LIMIT 件まで */
export async function getRelatedBeers(db: Db, { beer, brewery, style }: Pick<BeerDetail, "beer" | "brewery" | "style">): Promise<RelatedBeers> {
  return {
    sameBrewery: await selectFollowingBeers(db, eq(beers.breweryId, brewery.id), beer.id),
    sameStyle:
      style && style.name !== OTHER_STYLE_NAME
        ? // このビールを、並びの中の場所の目印に残して、同じブルワリーのほかのビールを外す
          await selectFollowingBeers(db, and(eq(beers.styleId, style.id), or(ne(beers.breweryId, brewery.id), eq(beers.id, beer.id))), beer.id)
        : [],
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
