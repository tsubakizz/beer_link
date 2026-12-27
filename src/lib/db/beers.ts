// ビールの読み出し。公開のページに出すのは、公開（approved）のビールで、ブルワリーも公開のものだけ。

import { and, asc, eq, type SQL } from "drizzle-orm";
import type { Db } from "#/lib/db/client.ts";
import { beers, beerStyles, breweries } from "#/lib/db/schema/index.ts";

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
