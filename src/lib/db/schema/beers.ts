import { check, index, integer, real, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { beerStyles } from "#/lib/db/schema/beer-styles.ts";
import { breweries } from "#/lib/db/schema/breweries.ts";
import {
  AVAILABILITIES,
  createdAt,
  janCodeOrNull,
  jsonOrNull,
  maxLengthOrNull,
  oneOf,
  oneOfOrNull,
  REVIEW_STATUSES,
  serialId,
  SHORT_DESCRIPTION_MAX,
  updatedAt,
  type DataSource,
} from "#/lib/db/schema/columns.ts";
import { users } from "#/lib/db/schema/users.ts";

/** 「その他」のスタイルを選んだときに書く、スタイルの名前の長さ */
export const CUSTOM_STYLE_TEXT_MAX = 100;

/** ビール */
export const beers = sqliteTable(
  "beers",
  {
    id: serialId(),
    name: text("name").notNull(),
    /** 読み（ひらがな）。並べ替えと、かなでの検索に使う */
    nameKana: text("name_kana"),
    /** 英語での名前 */
    nameEn: text("name_en"),
    /** 一覧とメタ情報に使う短い紹介文 */
    shortDescription: text("short_description"),
    description: text("description"),
    /** 補足情報（原材料、合う料理、受賞歴など）。1 行に 1 つ、「見出し：中身」。形の決まりは field-rules.ts の parseSupplement */
    supplement: text("supplement"),
    breweryId: integer("brewery_id")
      .notNull()
      .references(() => breweries.id),
    styleId: integer("style_id").references(() => beerStyles.id),
    /** 「その他」のスタイルを選んだときの、スタイルの名前 */
    customStyleText: text("custom_style_text"),
    abv: real("abv"),
    ibu: integer("ibu"),
    /** 提供の別：定番・季節・限定・終売。分からなければ空 */
    availability: text("availability", { enum: AVAILABILITIES }),
    /** JAN コード（8 桁か 13 桁の数字）。購入リンクの商品を引き当てるのに使う */
    janCode: text("jan_code"),
    /** 写真の R2 のキー */
    imageKey: text("image_key"),
    amazonUrl: text("amazon_url"),
    rakutenUrl: text("rakuten_url"),
    officialUrl: text("official_url"),
    otherShopUrl: text("other_shop_url"),
    status: text("status", { enum: REVIEW_STATUSES }).notNull().default("approved"),
    submittedBy: text("submitted_by").references(() => users.id),
    /**
     * 取り込み用の名前（<ブルワリーの取り込み用の名前>/<ファイルの中の key>）。URL には使わない。
     * 取り込みで入れたものと、取り込みでつないだものにだけ付く
     */
    importKey: text("import_key").unique(),
    /** 出典（確かめたページと、見た日） */
    sources: text("sources", { mode: "json" }).$type<Array<DataSource>>(),
    /** 出典と突き合わせて確かめた日（YYYY-MM-DD） */
    verifiedOn: text("verified_on"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    // 名前は、ブルワリーの中で 1 つ（旧版は全体で 1 つで、「IPA」のような名前を 2 つのブルワリーで持てなかった）
    unique("beers_brewery_id_name_unique").on(table.breweryId, table.name),
    index("beers_style_id_idx").on(table.styleId),
    check("beers_short_description_check", maxLengthOrNull(table.shortDescription, SHORT_DESCRIPTION_MAX)),
    check("beers_custom_style_text_check", maxLengthOrNull(table.customStyleText, CUSTOM_STYLE_TEXT_MAX)),
    check("beers_status_check", oneOf(table.status, REVIEW_STATUSES)),
    check("beers_availability_check", oneOfOrNull(table.availability, AVAILABILITIES)),
    check("beers_jan_code_check", janCodeOrNull(table.janCode)),
    check("beers_sources_check", jsonOrNull(table.sources)),
  ],
);

export type Beer = typeof beers.$inferSelect;
