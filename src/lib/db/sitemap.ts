// sitemap.xml に載せるページを集める。検索に載せるページ（公開のもの、ビールのある専用の一覧）だけ。

import { and, asc, eq, ne } from "drizzle-orm";
import { listBeerFilterOptions, OTHER_STYLE_NAME, publishedBeer } from "#/lib/db/beers.ts";
import { listBreweryPrefectures } from "#/lib/db/breweries.ts";
import type { Db } from "#/lib/db/client.ts";
import { beers, beerStyles, breweries } from "#/lib/db/schema/index.ts";
import type { SitemapEntry } from "#/lib/sitemap.ts";

/** データによらないページ */
export const STATIC_PATHS = [
  "/",
  "/beers",
  "/breweries",
  "/styles",
  "/guides",
  "/guides/beginners",
  "/guides/tasting",
  "/about",
  "/terms",
  "/privacy",
  "/contact",
] as const;

export async function listSitemapEntries(db: Db): Promise<Array<SitemapEntry>> {
  const styles = await db
    .select({ id: beerStyles.id, updatedAt: beerStyles.updatedAt })
    .from(beerStyles)
    .where(and(eq(beerStyles.status, "approved"), ne(beerStyles.name, OTHER_STYLE_NAME)))
    .orderBy(asc(beerStyles.id));
  const breweryRows = await db
    .select({ id: breweries.id, updatedAt: breweries.updatedAt })
    .from(breweries)
    .where(eq(breweries.status, "approved"))
    .orderBy(asc(breweries.id));
  const beerRows = await db
    .select({ id: beers.id, updatedAt: beers.updatedAt })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(publishedBeer)
    .orderBy(asc(beers.id));
  const options = await listBeerFilterOptions(db);
  const breweryPrefectures = await listBreweryPrefectures(db);

  return [
    ...STATIC_PATHS.map((path) => ({ path })),
    ...styles.map((style) => ({ path: `/styles/${style.id}`, lastModified: style.updatedAt })),
    ...breweryRows.map((brewery) => ({ path: `/breweries/${brewery.id}`, lastModified: brewery.updatedAt })),
    ...beerRows.map((beer) => ({ path: `/beers/${beer.id}`, lastModified: beer.updatedAt })),
    ...breweryPrefectures.map((prefecture) => ({ path: `/breweries/prefecture/${prefecture.id}` })),
    ...options.styles.map((style) => ({ path: `/beers/style/${style.id}` })),
    ...options.breweries.map((brewery) => ({ path: `/beers/brewery/${brewery.id}` })),
    ...options.prefectures.map((prefecture) => ({ path: `/beers/prefecture/${prefecture.id}` })),
    ...options.bitterness.map((level) => ({ path: `/beers/bitterness/${level.value}` })),
    ...options.abv.map((level) => ({ path: `/beers/abv/${level.value}` })),
  ];
}
