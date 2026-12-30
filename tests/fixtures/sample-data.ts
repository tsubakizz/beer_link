// 画面のテスト（dip e2e）用の見本データ。作りもの。node scripts/db.ts sample で、手元の D1 に入れる。
// 何度入れても同じ結果になる。画面のテストは、ここにある数や名前を当てにしてよい。

import { like, notInArray } from "drizzle-orm";
import {
  accounts,
  beerFavorites,
  beers,
  beerStyleOtherNames,
  beerStyleRelations,
  beerStyles,
  breweries,
  contacts,
  loginCodeSends,
  reviews,
  sessions,
  STYLE_RELATION,
  users,
  verifications,
} from "#/lib/db/schema/index.ts";
import { excludedColumns, sqlBuilder, toStatement } from "#/lib/db/statements.ts";
import type { Statement } from "#/lib/sql.ts";

const AT = new Date("2025-01-02T03:04:05Z");

/** 見本のスタイルの数。一覧が 2 ページになる数にしてある */
export const SAMPLE_STYLE_COUNT = 35;

/** 見本のうち、中身のそろったスタイル（別名・関連・ビールがある） */
/** 解説（guide）の入ったスタイル。ほかのスタイルには、解説がない */
export const SAMPLE_STYLE = {
  id: 1,
  name: "見本IPA",
  otherName: "見本インディア・ペールエール",
  summary: "見本IPAとは、ホップの香りと苦味を前に出した、見本のビールです。",
  question: "見本IPAは、なぜ苦いのですか？",
} as const;

/** 酸味が 5 のスタイル（絞り込みのテストに使う） */
export const SAMPLE_SOUR_STYLE = { id: 2, name: "見本ランビック" } as const;

/**
 * 中身のそろったビール（スタイル・度数・IBU・購入先・レビュー 2 件がある）。苦味は強め、度数は普通。
 * 集めたデータから入ったものの見本でもある（読み、英語名、提供の別＝定番、JAN コード、出典、確かめた日がある）
 */
export const SAMPLE_BEER = {
  id: 1,
  name: "見本のIPA",
  reviewCount: 2,
  averageRating: "4.5",
  nameKana: "みほんのあいぴーえー",
  nameEn: "Mihon IPA",
  janCode: "4901234567894",
} as const;

/** 苦味も度数も弱めのビール。レビューはない。提供の別は「季節」 */
export const SAMPLE_LIGHT_BEER = { id: 2, name: "見本のライトラガー" } as const;

/** スタイルが「その他」のビール（スタイルの名前を自分で書いたもの）。所在地のない、閉業したブルワリーのもの。提供の別は「終売」 */
export const SAMPLE_OTHER_STYLE_BEER = { id: 3, name: "見本のフルーツエール", customStyleText: "見本フルーツエール" } as const;

/** 見本のビールの数（公開のもの）。ほかに、申請中のものと、申請中のブルワリーのものが 1 つずつある */
export const SAMPLE_BEER_COUNT = 3;

/** レビューを書いた会員 */
export const SAMPLE_USER = { id: "sample-user-1", displayName: "見本の会員" } as const;

/**
 * ビールが 2 つあり、Web サイトだけを持つブルワリー（購入の枠は出ない）。
 * 集めたデータから入ったものの見本でもある（読み、英語名、創業の年、公式の SNS、出典、確かめた日がある）
 */
export const SAMPLE_BREWERY = {
  id: 1,
  name: "見本ブルワリー",
  prefectureId: 13,
  prefectureName: "東京都",
  beerCount: 2,
  nameKana: "みほんぶるわりー",
  nameEn: "Mihon Brewery",
  foundedYear: 2018,
  importKey: "mihon-brewery",
} as const;

/** 見本の出典（ブルワリーとビールに、同じものを付けてある）と、確かめた日 */
export const SAMPLE_SOURCE = { url: "https://brewery.example.com/about", fetched: "2026-12-01", note: "所在地、創業の年" } as const;
const SAMPLE_VERIFIED_ON = "2026-12-02";

/** 上の出典と日付が、画面に出るときの形（リンクの文字、見た日、確かめた日） */
export const SAMPLE_SOURCE_SHOWN = { text: "brewery.example.com/about", fetched: "2026年12月1日", verified: "2026年12月2日" } as const;

/** 見本のブルワリーの、公式の SNS */
export const SAMPLE_BREWERY_SNS = { x: "https://x.com/mihon_brewery", instagram: "https://www.instagram.com/mihon_brewery/" } as const;

/** 閉業したブルワリー（所在地もない）。「その他」のスタイルのビールが 1 つある */
export const SAMPLE_CLOSED_BREWERY = { id: 3, name: "見本の所在地なし醸造" } as const;

/** ビールがなく、公式ショップと Amazon を持つブルワリー */
export const SAMPLE_SHOP_BREWERY = { id: 2, name: "見本ショップ醸造", prefectureId: 1, prefectureName: "北海道" } as const;

/** 見本のブルワリーの数（公開のもの）。ほかに、申請中のものが 1 つある */
export const SAMPLE_BREWERY_COUNT = 3;

/** 画面のテストが作る会員のメールアドレスの頭。入れ直すときに、この会員と、その人が作ったものを消す */
export const E2E_EMAIL_PREFIX = "e2e-";

/** 見本のレビューの番号。これ以外のレビューは、画面のテストが作ったもの */
const SAMPLE_REVIEW_IDS = [1, 2];

/** 見本のビールの番号（申請中のものも含む）。これ以外は、画面のテストが作ったもの（申請したもの、管理画面から足したもの） */
const SAMPLE_BEER_IDS = [1, 2, 3, 4, 5];
const SAMPLE_BREWERY_IDS = [1, 2, 3, 4];

/** 「その他」のスタイル（スタイルが一覧にないビールのための入れ物）の番号 */
const OTHER_STYLE_ID = 100;

/** 見本のスタイルの番号（「その他」も含む）と、その別名・関係の番号 */
const SAMPLE_STYLE_IDS = [...Array.from({ length: SAMPLE_STYLE_COUNT }, (_, index) => index + 1), OTHER_STYLE_ID];
const SAMPLE_OTHER_NAME_IDS = [1];
const SAMPLE_RELATION_IDS = [1, 2, 3];

export function sampleStatements(): Array<Statement> {
  // 前の回の画面のテストが作ったものを消す（毎回、同じ状態から始める）。参照している側から先に消す
  const statements: Array<Statement> = [
    toStatement(sqlBuilder.delete(reviews).where(notInArray(reviews.id, SAMPLE_REVIEW_IDS))),
    toStatement(sqlBuilder.delete(beerFavorites)),
    toStatement(sqlBuilder.delete(contacts)),
    toStatement(sqlBuilder.delete(beers).where(notInArray(beers.id, SAMPLE_BEER_IDS))),
    toStatement(sqlBuilder.delete(breweries).where(notInArray(breweries.id, SAMPLE_BREWERY_IDS))),
    // 消すスタイルの別名と関係は、スタイルと一緒に消える。見本のスタイルに足されたものは、ここで消す
    toStatement(sqlBuilder.delete(beerStyleOtherNames).where(notInArray(beerStyleOtherNames.id, SAMPLE_OTHER_NAME_IDS))),
    toStatement(sqlBuilder.delete(beerStyleRelations).where(notInArray(beerStyleRelations.id, SAMPLE_RELATION_IDS))),
    toStatement(sqlBuilder.delete(beerStyles).where(notInArray(beerStyles.id, SAMPLE_STYLE_IDS))),
    toStatement(sqlBuilder.delete(sessions)),
    toStatement(sqlBuilder.delete(accounts)),
    toStatement(sqlBuilder.delete(verifications)),
    toStatement(sqlBuilder.delete(loginCodeSends)),
    toStatement(sqlBuilder.delete(users).where(like(users.email, `${E2E_EMAIL_PREFIX}%`))),
  ];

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
      guide: {
        summary: SAMPLE_STYLE.summary,
        appearance: "金色から銅色。",
        aroma: "柑橘のような香り。",
        taste: "しっかりした苦味。",
        mouthfeel: "中くらいの軽さ。",
        ingredients: "見本のホップを、たっぷり使います。",
        pairing: "見本の揚げもの。",
        glassware: "見本のグラス。",
        differences: [
          { style: SAMPLE_SOUR_STYLE.name, text: "見本ランビックは、苦味がなく、酸味が強い。" },
          // 登録にない名前。ページには出ない
          { style: "登録にないスタイル", text: "出ないはずの文。" },
        ],
        examples: [{ name: "見本の定番IPA", brewery: "見本の海外醸造所", country: "見本の国" }],
        faqs: [{ question: SAMPLE_STYLE.question, answer: "ホップをたくさん使うからです。" }],
        classifications: [{ guide: "見本の分類 2021", code: "21A", name: "Mihon IPA" }],
        sources: [{ ...SAMPLE_SOURCE }],
        verifiedOn: SAMPLE_VERIFIED_ON,
      },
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
    // スタイルが一覧にないビールのための入れ物。スタイルの一覧には出ない（SAMPLE_STYLE_COUNT に数えない）
    {
      id: OTHER_STYLE_ID,
      name: "その他",
      shortDescription: null,
      description: null,
      history: null,
      origin: null,
      bitterness: null,
      sweetness: null,
      body: null,
      aroma: null,
      sourness: null,
      abvMin: null,
      abvMax: null,
      ibuMin: null,
      ibuMax: null,
      srmMin: null,
      srmMax: null,
      servingTempMin: null,
      servingTempMax: null,
    },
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
      nameKana: SAMPLE_BREWERY.nameKana,
      nameEn: SAMPLE_BREWERY.nameEn,
      foundedYear: SAMPLE_BREWERY.foundedYear,
      xUrl: SAMPLE_BREWERY_SNS.x,
      instagramUrl: SAMPLE_BREWERY_SNS.instagram,
      importKey: SAMPLE_BREWERY.importKey,
      sources: [{ ...SAMPLE_SOURCE }],
      verifiedOn: SAMPLE_VERIFIED_ON,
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
      id: SAMPLE_CLOSED_BREWERY.id,
      name: SAMPLE_CLOSED_BREWERY.name,
      shortDescription: null,
      description: null,
      prefectureId: null,
      address: null,
      websiteUrl: null,
      officialShopUrl: null,
      amazonUrl: null,
      status: "approved" as const,
      operatingStatus: "closed" as const,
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

  const sampleBeers = [
    {
      id: SAMPLE_BEER.id,
      name: SAMPLE_BEER.name,
      shortDescription: "見本のビール。",
      description: "見本のビールです。\nホップの香りが強く、苦味もしっかりしています。",
      // 並びは、画面では決まった順になる。知らない見出しの行は、出ない
      supplement: "合う料理：見本の唐揚げ\n原材料：麦芽、見本のホップ\n見本の見出し：出ないはずの文",
      breweryId: SAMPLE_BREWERY.id,
      styleId: SAMPLE_STYLE.id,
      customStyleText: null,
      abv: 6.5,
      ibu: 55,
      officialUrl: "https://brewery.example.com/beers/ipa",
      // アフィリエイトの形のリンク（画面に「PR」が出る）
      rakutenUrl: "https://hb.afl.rakuten.co.jp/hgc/example/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fexample%2Fipa",
      status: "approved" as const,
      nameKana: SAMPLE_BEER.nameKana,
      nameEn: SAMPLE_BEER.nameEn,
      availability: "regular" as const,
      janCode: SAMPLE_BEER.janCode,
      importKey: `${SAMPLE_BREWERY.importKey}/ipa`,
      sources: [{ ...SAMPLE_SOURCE }],
      verifiedOn: SAMPLE_VERIFIED_ON,
    },
    {
      id: SAMPLE_LIGHT_BEER.id,
      name: SAMPLE_LIGHT_BEER.name,
      shortDescription: "軽い、見本のビール。",
      description: null,
      breweryId: SAMPLE_BREWERY.id,
      styleId: 3,
      customStyleText: null,
      abv: 4.5,
      ibu: 15,
      officialUrl: null,
      rakutenUrl: null,
      status: "approved" as const,
      availability: "seasonal" as const,
    },
    {
      id: SAMPLE_OTHER_STYLE_BEER.id,
      name: SAMPLE_OTHER_STYLE_BEER.name,
      shortDescription: null,
      description: null,
      breweryId: 3,
      styleId: OTHER_STYLE_ID,
      customStyleText: SAMPLE_OTHER_STYLE_BEER.customStyleText,
      abv: null,
      ibu: null,
      officialUrl: null,
      rakutenUrl: null,
      status: "approved" as const,
      availability: "discontinued" as const,
    },
    {
      id: 4,
      name: "見本の申請中ビール",
      shortDescription: null,
      description: null,
      breweryId: SAMPLE_BREWERY.id,
      styleId: SAMPLE_STYLE.id,
      customStyleText: null,
      abv: 9,
      ibu: 30,
      officialUrl: null,
      rakutenUrl: null,
      status: "pending" as const,
    },
    {
      id: 5,
      name: "見本の申請中醸造のビール",
      shortDescription: null,
      description: null,
      breweryId: 4,
      styleId: SAMPLE_STYLE.id,
      customStyleText: null,
      abv: 9,
      ibu: 30,
      officialUrl: null,
      rakutenUrl: null,
      status: "approved" as const,
    },
  ];
  for (const beer of sampleBeers) {
    statements.push(
      toStatement(
        sqlBuilder
          .insert(beers)
          .values({ ...beer, createdAt: AT, updatedAt: AT })
          .onConflictDoUpdate({ target: beers.id, set: excludedColumns(beers) }),
      ),
    );
  }

  const sampleUsers = [
    { id: SAMPLE_USER.id, email: "sample-user-1@example.com", displayName: SAMPLE_USER.displayName },
    { id: "sample-user-2", email: "sample-user-2@example.com", displayName: null },
  ];
  for (const user of sampleUsers) {
    statements.push(
      toStatement(
        sqlBuilder
          .insert(users)
          .values({ ...user, createdAt: AT, updatedAt: AT })
          .onConflictDoUpdate({ target: users.id, set: excludedColumns(users) }),
      ),
    );
  }

  const sampleReviews = [
    {
      id: 1,
      userId: SAMPLE_USER.id,
      beerId: SAMPLE_BEER.id,
      rating: 5,
      bitterness: 5,
      sweetness: 2,
      body: 3,
      aroma: 5,
      sourness: 1,
      comment: "見本のレビューです。\n香りがよく、また飲みたい。",
      createdAt: new Date("2025-02-03T04:05:06Z"),
    },
    {
      id: 2,
      userId: "sample-user-2",
      beerId: SAMPLE_BEER.id,
      rating: 4,
      bitterness: null,
      sweetness: null,
      body: null,
      aroma: null,
      sourness: null,
      comment: null,
      createdAt: new Date("2025-03-04T05:06:07Z"),
    },
  ];
  for (const review of sampleReviews) {
    statements.push(
      toStatement(
        sqlBuilder
          .insert(reviews)
          .values({ ...review, updatedAt: review.createdAt })
          .onConflictDoUpdate({ target: reviews.id, set: excludedColumns(reviews) }),
      ),
    );
  }

  return statements;
}
