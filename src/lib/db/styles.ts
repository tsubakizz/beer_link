// ビアスタイルの読み出し。公開のページに出すのは、公開（approved）のものだけ。
// 「その他」（スタイルが一覧にないビールのための入れ物）は、一覧にも詳細にも出さない。

import { and, asc, eq, exists, gte, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { OTHER_STYLE_NAME, selectBeerPage, type BeerSummary } from "#/lib/db/beers.ts";
import type { Db } from "#/lib/db/client.ts";
import { beers, beerStyleOtherNames, beerStyleRelations, beerStyles, STYLE_RELATION, type BeerStyle } from "#/lib/db/schema/index.ts";
import { contains, containsInAnyKana } from "#/lib/db/search.ts";
import { FLAVORS } from "#/lib/flavors.ts";
import { inOrderOf, pageIds, sortByName } from "#/lib/name-order.ts";
import type { StyleFilters } from "#/lib/style-filters.ts";
import { readStyleGuide, type StyleGuide } from "#/lib/style-guide.ts";

/** スタイルの詳細に並べるビールの数 */
export const STYLE_BEERS_LIMIT = 12;

/** 公開のページに出してよいスタイル */
const published = and(eq(beerStyles.status, "approved"), ne(beerStyles.name, OTHER_STYLE_NAME));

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
        containsInAnyKana(beerStyles.name, filters.q),
        contains(beerStyles.description, filters.q),
        exists(
          db
            .select({ one: sql`1` })
            .from(beerStyleOtherNames)
            .where(and(eq(beerStyleOtherNames.styleId, beerStyles.id), containsInAnyKana(beerStyleOtherNames.name, filters.q))),
        ),
      ),
    );
  }
  return conditions;
}

/** スタイルの一覧。名前の順で、1 ページ分（読み方は src/lib/name-order.ts の頭） */
export async function listStyles(db: Db, filters: StyleFilters): Promise<{ styles: Array<BeerStyle>; totalCount: number }> {
  const names = await db
    .select({ id: beerStyles.id, name: beerStyles.name })
    .from(beerStyles)
    .where(and(...conditionsOf(db, filters)))
    .orderBy(asc(beerStyles.id));
  const ids = pageIds(sortByName(names), filters.page);
  const styles =
    ids.length > 0
      ? await db
          .select()
          .from(beerStyles)
          .where(and(inArray(beerStyles.id, ids), published))
      : [];
  return { styles: inOrderOf(ids, styles), totalCount: names.length };
}

export type StyleLink = { id: number; name: string };

/** 似たスタイルとの違い：相手のスタイル、どこが違うかの 1 文、数字の比較に使う幅 */
export type StyleComparison = Pick<BeerStyle, "id" | "name" | "abvMin" | "abvMax" | "ibuMin" | "ibuMax" | "srmMin" | "srmMax"> & { text: string };

export type StyleDetail = {
  style: BeerStyle;
  /** 解説の本文（data/styles/ から取り込んだもの）。なければ null */
  guide: StyleGuide | null;
  /** 解説の「似たスタイルとの違い」のうち、公開のスタイルのもの。書かれた順 */
  comparisons: Array<StyleComparison>;
  otherNames: Array<string>;
  parents: Array<StyleLink>;
  children: Array<StyleLink>;
  siblings: Array<StyleLink>;
  /** このスタイルのビール（名前の順で、STYLE_BEERS_LIMIT 件まで） */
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

  const guide = readStyleGuide(style.guide);
  const differences = guide?.differences ?? [];
  const compared =
    differences.length > 0
      ? await db
          .select({
            id: beerStyles.id,
            name: beerStyles.name,
            abvMin: beerStyles.abvMin,
            abvMax: beerStyles.abvMax,
            ibuMin: beerStyles.ibuMin,
            ibuMax: beerStyles.ibuMax,
            srmMin: beerStyles.srmMin,
            srmMax: beerStyles.srmMax,
          })
          .from(beerStyles)
          .where(
            and(
              inArray(
                beerStyles.name,
                differences.map((difference) => difference.style),
              ),
              published,
            ),
          )
      : [];
  const comparisons = differences.flatMap((difference) => {
    const found = compared.find((row) => row.name === difference.style);
    return found ? [{ ...found, text: difference.text }] : [];
  });

  // 並びは、このスタイルのビールの一覧（/beers/style/<番号>）の頭と同じ
  const { beers: styleBeers } = await selectBeerPage(db, eq(beers.styleId, id), { perPage: STYLE_BEERS_LIMIT });

  return {
    style,
    guide,
    comparisons,
    otherNames: otherNames.map((row) => row.name),
    parents: linksOf(STYLE_RELATION.parent),
    children: linksOf(STYLE_RELATION.child),
    siblings: linksOf(STYLE_RELATION.sibling),
    beers: styleBeers,
  };
}
