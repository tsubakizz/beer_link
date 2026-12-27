// ブルワリーの読み出し。公開のページに出すのは、公開（approved）のものだけ。

import { and, asc, count, eq, inArray, or, type SQL } from "drizzle-orm";
import type { BreweryFilters } from "#/lib/brewery-filters.ts";
import { publishedBeer, selectBeerSummaries, type BeerSummary } from "#/lib/db/beers.ts";
import type { Db } from "#/lib/db/client.ts";
import { beers, breweries, prefectures, type Brewery, type Prefecture } from "#/lib/db/schema/index.ts";
import { contains } from "#/lib/db/search.ts";
import { ITEMS_PER_PAGE } from "#/lib/pagination.ts";

/** ブルワリーの詳細に並べるビールの数 */
export const BREWERY_BEERS_LIMIT = 12;

const published = eq(breweries.status, "approved");

/** 一覧のカードに出すブルワリー */
export type BrewerySummary = {
  id: number;
  name: string;
  shortDescription: string | null;
  description: string | null;
  imageKey: string | null;
  prefecture: Prefecture | null;
  /** 公開のビールの数 */
  beerCount: number;
};

/** ブルワリーごとの、公開のビールの数 */
async function beerCounts(db: Db, breweryIds: Array<number>): Promise<Map<number, number>> {
  if (breweryIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({ breweryId: beers.breweryId, value: count() })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(and(inArray(beers.breweryId, breweryIds), publishedBeer))
    .groupBy(beers.breweryId);
  return new Map(rows.map((row) => [row.breweryId, row.value]));
}

/** ブルワリーの一覧。名前の順で、1 ページ分 */
export async function listBreweries(
  db: Db,
  filters: BreweryFilters,
): Promise<{ breweries: Array<BrewerySummary>; totalCount: number }> {
  const conditions: Array<SQL | undefined> = [published];
  if (filters.prefectureId !== null) {
    conditions.push(eq(breweries.prefectureId, filters.prefectureId));
  }
  if (filters.q) {
    conditions.push(or(contains(breweries.name, filters.q), contains(breweries.description, filters.q)));
  }
  const where = and(...conditions);

  const [total] = await db.select({ value: count() }).from(breweries).where(where);
  const rows = await db
    .select({
      id: breweries.id,
      name: breweries.name,
      shortDescription: breweries.shortDescription,
      description: breweries.description,
      imageKey: breweries.imageKey,
      prefecture: prefectures,
    })
    .from(breweries)
    .leftJoin(prefectures, eq(breweries.prefectureId, prefectures.id))
    .where(where)
    .orderBy(asc(breweries.name))
    .limit(ITEMS_PER_PAGE)
    .offset((filters.page - 1) * ITEMS_PER_PAGE);

  const counts = await beerCounts(
    db,
    rows.map((row) => row.id),
  );
  return {
    breweries: rows.map((row) => ({ ...row, beerCount: counts.get(row.id) ?? 0 })),
    totalCount: total?.value ?? 0,
  };
}

/** 公開のブルワリーがある都道府県（絞り込みの選択肢）。都道府県コードの順 */
export async function listBreweryPrefectures(db: Db): Promise<Array<Prefecture>> {
  return db
    .selectDistinct({ id: prefectures.id, name: prefectures.name })
    .from(prefectures)
    .innerJoin(breweries, eq(breweries.prefectureId, prefectures.id))
    .where(published)
    .orderBy(asc(prefectures.id));
}

export type BreweryDetail = {
  brewery: Brewery;
  prefecture: Prefecture | null;
  /** 公開のビールの数 */
  beerCount: number;
  /** このブルワリーのビール（BREWERY_BEERS_LIMIT 件まで） */
  beers: Array<BeerSummary>;
};

/** ブルワリーの詳細。ない・公開でないなら null */
export async function getBreweryDetail(db: Db, id: number): Promise<BreweryDetail | null> {
  const [row] = await db
    .select({ brewery: breweries, prefecture: prefectures })
    .from(breweries)
    .leftJoin(prefectures, eq(breweries.prefectureId, prefectures.id))
    .where(and(eq(breweries.id, id), published))
    .limit(1);
  if (!row) {
    return null;
  }
  const counts = await beerCounts(db, [id]);
  const breweryBeers = await selectBeerSummaries(db, eq(beers.breweryId, id), { orderBy: asc(beers.name), limit: BREWERY_BEERS_LIMIT });
  return { brewery: row.brewery, prefecture: row.prefecture, beerCount: counts.get(id) ?? 0, beers: breweryBeers };
}
