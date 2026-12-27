// 画面のテスト（dip e2e）用の見本データ。作りもの。node scripts/db.ts sample で、手元の D1 に入れる。
// 何度入れても同じ結果になる。画面のテストは、ここにある数や名前を当てにしてよい。

import { beers, beerStyleOtherNames, beerStyleRelations, beerStyles, breweries, STYLE_RELATION } from "#/lib/db/schema/index.ts";
import { excludedColumns, sqlBuilder, toStatement } from "#/lib/db/statements.ts";
import type { Statement } from "#/lib/sql.ts";

const AT = new Date("2025-01-02T03:04:05Z");

/** 見本のスタイルの数。一覧が 2 ページになる数にしてある */
export const SAMPLE_STYLE_COUNT = 35;

/** 見本のうち、中身のそろったスタイル（別名・関連・ビールがある） */
export const SAMPLE_STYLE = { id: 1, name: "見本IPA", otherName: "見本インディア・ペールエール" } as const;

/** 酸味が 5 のスタイル（絞り込みのテストに使う） */
export const SAMPLE_SOUR_STYLE = { id: 2, name: "見本ランビック" } as const;

export const SAMPLE_BEER = { id: 1, name: "見本のIPA" } as const;

/** ビールが 1 つあり、Web サイトだけを持つブルワリー（購入の枠は出ない） */
export const SAMPLE_BREWERY = { id: 1, name: "見本ブルワリー", prefectureId: 13, prefectureName: "東京都" } as const;

/** ビールがなく、公式ショップと Amazon を持つブルワリー */
export const SAMPLE_SHOP_BREWERY = { id: 2, name: "見本ショップ醸造", prefectureId: 1, prefectureName: "北海道" } as const;

/** 見本のブルワリーの数（公開のもの）。ほかに、申請中のものが 1 つある */
export const SAMPLE_BREWERY_COUNT = 3;

export function sampleStatements(): Array<Statement> {
  const statements: Array<Statement> = [];

  const styles = [
    {
      id: SAMPLE_STYLE.id,
      name: SAMPLE_STYLE.name,
      shortDescription: "ホップの香りと苦味が特徴の、見本のスタイル。",
      description: "ホップをたっぷり使った、見本のスタイルです。\n柑橘のような香りと、しっかりした苦味があります。",
      history: "見本の歴史です。",
      origin: "見本の国",
      bitterness: 5,
      sweetness: 2,
      body: 3,
      aroma: 5,
      sourness: 1,
      abvMin: 5.5,
      abvMax: 7.5,
      ibuMin: 40,
      ibuMax: 70,
      srmMin: 6,
      srmMax: 14,
      servingTempMin: 7,
      servingTempMax: 10,
    },
    {
      id: SAMPLE_SOUR_STYLE.id,
      name: SAMPLE_SOUR_STYLE.name,
      shortDescription: "自然発酵の、強い酸味。",
      description: "酸味の強い、見本のスタイルです。",
      history: null,
      origin: "見本の地方",
      bitterness: 0,
      sweetness: 1,
      body: 2,
      aroma: 5,
      sourness: 5,
      abvMin: 5,
      abvMax: 6.5,
      ibuMin: 0,
      ibuMax: 10,
      srmMin: 3,
      srmMax: 7,
      servingTempMin: 8,
      servingTempMax: 12,
    },
    // 残りは、色（SRM）と味を少しずつ変えたもの
    ...Array.from({ length: SAMPLE_STYLE_COUNT - 2 }, (_, index) => ({
      id: index + 3,
      name: `見本スタイル ${String(index + 1).padStart(2, "0")}`,
      shortDescription: `見本のスタイル（${index + 1}）。`,
      description: null,
      history: null,
      origin: null,
      bitterness: (index % 5) + 1,
      sweetness: ((index + 1) % 5) + 1,
      body: ((index + 2) % 5) + 1,
      aroma: ((index + 3) % 5) + 1,
      sourness: 1,
      abvMin: 4,
      abvMax: 5 + (index % 4),
      ibuMin: 10,
      ibuMax: 20 + index,
      srmMin: 2 + index,
      srmMax: 4 + index,
      servingTempMin: 4,
      servingTempMax: 8,
    })),
  ];
  for (const style of styles) {
    statements.push(
      toStatement(
        sqlBuilder
          .insert(beerStyles)
          .values({ ...style, status: "approved", createdAt: AT, updatedAt: AT })
          .onConflictDoUpdate({ target: beerStyles.id, set: excludedColumns(beerStyles) }),
      ),
    );
  }

  statements.push(
    toStatement(
      sqlBuilder
        .insert(beerStyleOtherNames)
        .values({ id: 1, styleId: SAMPLE_STYLE.id, name: SAMPLE_STYLE.otherName, createdAt: AT })
        .onConflictDoUpdate({ target: beerStyleOtherNames.id, set: excludedColumns(beerStyleOtherNames) }),
    ),
  );

  const relations = [
    { id: 1, styleId: SAMPLE_STYLE.id, relatedStyleId: 3, relationType: STYLE_RELATION.parent },
    { id: 2, styleId: SAMPLE_STYLE.id, relatedStyleId: 4, relationType: STYLE_RELATION.child },
    { id: 3, styleId: SAMPLE_STYLE.id, relatedStyleId: 5, relationType: STYLE_RELATION.sibling },
  ];
  for (const relation of relations) {
    statements.push(
      toStatement(
        sqlBuilder
          .insert(beerStyleRelations)
          .values({ ...relation, createdAt: AT })
          .onConflictDoUpdate({ target: beerStyleRelations.id, set: excludedColumns(beerStyleRelations) }),
      ),
    );
  }

  const sampleBreweries = [
    {
      id: SAMPLE_BREWERY.id,
      name: SAMPLE_BREWERY.name,
      shortDescription: "見本の醸造所。",
      description: "見本の醸造所です。\nホップの効いたビールを造っています。",
      prefectureId: SAMPLE_BREWERY.prefectureId,
      address: "見本区見本町1-2-3",
      websiteUrl: "https://brewery.example.com",
      officialShopUrl: null,
      amazonUrl: null,
      status: "approved" as const,
    },
    {
      id: SAMPLE_SHOP_BREWERY.id,
      name: SAMPLE_SHOP_BREWERY.name,
      shortDescription: "公式ショップのある、見本の醸造所。",
      description: null,
      prefectureId: SAMPLE_SHOP_BREWERY.prefectureId,
      address: null,
      websiteUrl: "https://shop-brewery.example.com",
      officialShopUrl: "https://shop-brewery.example.com/shop",
      amazonUrl: "https://www.amazon.co.jp/example",
      status: "approved" as const,
    },
    {
      id: 3,
      name: "見本の所在地なし醸造",
      shortDescription: null,
      description: null,
      prefectureId: null,
      address: null,
      websiteUrl: null,
      officialShopUrl: null,
      amazonUrl: null,
      status: "approved" as const,
    },
    {
      id: 4,
      name: "見本の申請中醸造",
      shortDescription: null,
      description: null,
      prefectureId: SAMPLE_BREWERY.prefectureId,
      address: null,
      websiteUrl: null,
      officialShopUrl: null,
      amazonUrl: null,
      status: "pending" as const,
    },
  ];
  for (const brewery of sampleBreweries) {
    statements.push(
      toStatement(
        sqlBuilder
          .insert(breweries)
          .values({ ...brewery, createdAt: AT, updatedAt: AT })
          .onConflictDoUpdate({ target: breweries.id, set: excludedColumns(breweries) }),
      ),
    );
  }

  statements.push(
    toStatement(
      sqlBuilder
        .insert(beers)
        .values({
          id: SAMPLE_BEER.id,
          name: SAMPLE_BEER.name,
          shortDescription: "見本のビール。",
          breweryId: SAMPLE_BREWERY.id,
          styleId: SAMPLE_STYLE.id,
          abv: 6.5,
          ibu: 55,
          status: "approved",
          createdAt: AT,
          updatedAt: AT,
        })
        .onConflictDoUpdate({ target: beers.id, set: excludedColumns(beers) }),
    ),
  );

  return statements;
}
