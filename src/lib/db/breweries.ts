// ブルワリーの読み出し。公開のページに出すのは、公開（approved）のものだけ。

import { and, asc, count, eq, inArray, or, type SQL } from "drizzle-orm";
import type { BreweryFilters } from "#/lib/brewery-filters.ts";
import { publishedBeer, selectBeerPage, type BeerSummary } from "#/lib/db/beers.ts";
import type { Db } from "#/lib/db/client.ts";
import { beers, breweries, prefectures, type Brewery, type OperatingStatus, type Prefecture } from "#/lib/db/schema/index.ts";
import { contains, nameContains } from "#/lib/db/search.ts";
import { inOrderOf, pageIds, sortByName } from "#/lib/name-order.ts";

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
  /** 営業しているか（閉業なら、カードに印を出す） */
  operatingStatus: OperatingStatus;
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

/** ブルワリーの一覧。名前の順（読みがあれば、読みの順）で、1 ページ分（読み方は src/lib/name-order.ts の頭）。キーワードは、名前・読み・英語での名前・紹介文に含むもの */
export async function listBreweries(
  db: Db,
  filters: BreweryFilters,
): Promise<{ breweries: Array<BrewerySummary>; totalCount: number }> {
  const conditions: Array<SQL | undefined> = [published];
  if (filters.prefectureId !== null) {
    conditions.push(eq(breweries.prefectureId, filters.prefectureId));
  }
  if (filters.q) {
    conditions.push(or(nameContains(breweries, filters.q), contains(breweries.description, filters.q)));
  }

  const names = await db
    .select({ id: breweries.id, name: breweries.name, nameKana: breweries.nameKana })
    .from(breweries)
    .where(and(...conditions))
    .orderBy(asc(breweries.id));
  const ids = pageIds(sortByName(names), filters.page);
  const rows =
    ids.length > 0
      ? await db
          .select({
            id: breweries.id,
            name: breweries.name,
            shortDescription: breweries.shortDescription,
            description: breweries.description,
            imageKey: breweries.imageKey,
            operatingStatus: breweries.operatingStatus,
            prefecture: prefectures,
          })
          .from(breweries)
          .leftJoin(prefectures, eq(breweries.prefectureId, prefectures.id))
          .where(and(inArray(breweries.id, ids), published))
      : [];

  const counts = await beerCounts(db, ids);
  return {
    breweries: inOrderOf(ids, rows).map((row) => ({ ...row, beerCount: counts.get(row.id) ?? 0 })),
    totalCount: names.length,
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
  /** このブルワリーのビール（名前の順で、BREWERY_BEERS_LIMIT 件まで） */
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
  // 並びは、このブルワリーのビールの一覧（/beers/brewery/<番号>）の頭と同じ
  const { beers: breweryBeers, totalCount } = await selectBeerPage(db, eq(beers.breweryId, id), { perPage: BREWERY_BEERS_LIMIT });
  return { brewery: row.brewery, prefecture: row.prefecture, beerCount: totalCount, beers: breweryBeers };
}
