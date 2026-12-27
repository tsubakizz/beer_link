// ビアスタイルの読み出し。公開のページに出すのは、公開（approved）のものだけ。
// 「その他」（スタイルが一覧にないビールのための入れ物）は、一覧にも詳細にも出さない。

import { and, asc, count, eq, exists, gte, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import type { Db } from "#/lib/db/client.ts";
import {
  beers,
  beerStyleOtherNames,
  beerStyleRelations,
  beerStyles,
  breweries,
  STYLE_RELATION,
  type BeerStyle,
} from "#/lib/db/schema/index.ts";
import { FLAVORS } from "#/lib/flavors.ts";
import { ITEMS_PER_PAGE } from "#/lib/pagination.ts";
import type { StyleFilters } from "#/lib/style-filters.ts";

/** スタイルが一覧にないビールのための入れ物の名前 */
export const OTHER_STYLE_NAME = "その他";

/** スタイルの詳細に並べるビールの数 */
export const STYLE_BEERS_LIMIT = 12;

/** 公開のページに出してよいスタイル */
const published = and(eq(beerStyles.status, "approved"), ne(beerStyles.name, OTHER_STYLE_NAME));

/** 「〜を含む」の検索。% と _ は、その文字として探す */
function contains(column: AnySQLiteColumn, text: string): SQL {
  const pattern = `%${text.replace(/[\\%_]/g, "\\$&")}%`;
  return sql`${column} LIKE ${pattern} ESCAPE '\\'`;
}

function conditionsOf(db: Db, filters: Pick<StyleFilters, "q" | "ranges">): Array<SQL | undefined> {
  const conditions: Array<SQL | undefined> = [published];
  for (const { key } of FLAVORS) {
    const { min, max } = filters.ranges[key];
    if (min !== null) {
      conditions.push(gte(beerStyles[key], min));
    }
    if (max !== null) {
      conditions.push(lte(beerStyles[key], max));
    }
  }
  if (filters.q) {
    // 名前・説明・別名のどれかに含む
    conditions.push(
      or(
        contains(beerStyles.name, filters.q),
        contains(beerStyles.description, filters.q),
        exists(
          db
            .select({ one: sql`1` })
            .from(beerStyleOtherNames)
            .where(and(eq(beerStyleOtherNames.styleId, beerStyles.id), contains(beerStyleOtherNames.name, filters.q))),
        ),
      ),
    );
  }
  return conditions;
}

/** スタイルの一覧。名前の順で、1 ページ分 */
export async function listStyles(db: Db, filters: StyleFilters): Promise<{ styles: Array<BeerStyle>; totalCount: number }> {
  const where = and(...conditionsOf(db, filters));
  const [total] = await db.select({ value: count() }).from(beerStyles).where(where);
  const styles = await db
    .select()
    .from(beerStyles)
    .where(where)
    .orderBy(asc(beerStyles.name))
    .limit(ITEMS_PER_PAGE)
    .offset((filters.page - 1) * ITEMS_PER_PAGE);
  return { styles, totalCount: total?.value ?? 0 };
}

export type StyleLink = { id: number; name: string };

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
  style: { id: number; name: string } | null;
};

export type StyleDetail = {
  style: BeerStyle;
  otherNames: Array<string>;
  parents: Array<StyleLink>;
  children: Array<StyleLink>;
  siblings: Array<StyleLink>;
  /** このスタイルのビール（STYLE_BEERS_LIMIT 件まで） */
  beers: Array<BeerSummary>;
};

/** スタイルの詳細。ない・公開でない・「その他」なら null */
export async function getStyleDetail(db: Db, id: number): Promise<StyleDetail | null> {
  const [style] = await db
    .select()
    .from(beerStyles)
    .where(and(eq(beerStyles.id, id), published))
    .limit(1);
  if (!style) {
    return null;
  }

  const otherNames = await db
    .select({ name: beerStyleOtherNames.name })
    .from(beerStyleOtherNames)
    .where(eq(beerStyleOtherNames.styleId, id))
    .orderBy(asc(beerStyleOtherNames.id));

  const relations = await db
    .select({ relatedStyleId: beerStyleRelations.relatedStyleId, relationType: beerStyleRelations.relationType })
    .from(beerStyleRelations)
    .where(eq(beerStyleRelations.styleId, id))
    .orderBy(asc(beerStyleRelations.id));
  const relatedIds = [...new Set(relations.map((relation) => relation.relatedStyleId))];
  const related =
    relatedIds.length > 0
      ? await db
          .select({ id: beerStyles.id, name: beerStyles.name })
          .from(beerStyles)
          .where(and(inArray(beerStyles.id, relatedIds), published))
          .orderBy(asc(beerStyles.id))
      : [];
  const linksOf = (type: number): Array<StyleLink> => {
    const ids = new Set(relations.filter((relation) => relation.relationType === type).map((relation) => relation.relatedStyleId));
    return related.filter((link) => ids.has(link.id));
  };

  const styleBeers = await db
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
    })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .where(and(eq(beers.styleId, id), eq(beers.status, "approved"), eq(breweries.status, "approved")))
    .orderBy(asc(beers.id))
    .limit(STYLE_BEERS_LIMIT);

  return {
    style,
    otherNames: otherNames.map((row) => row.name),
    parents: linksOf(STYLE_RELATION.parent),
    children: linksOf(STYLE_RELATION.child),
    siblings: linksOf(STYLE_RELATION.sibling),
    beers: styleBeers.map((beer) => ({ ...beer, style: { id: style.id, name: style.name } })),
  };
}
