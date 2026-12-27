import { check, index, integer, real, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { beerStyles } from "#/lib/db/schema/beer-styles.ts";
import { breweries } from "#/lib/db/schema/breweries.ts";
import {
  createdAt,
  maxLengthOrNull,
  oneOf,
  REVIEW_STATUSES,
  serialId,
  SHORT_DESCRIPTION_MAX,
  updatedAt,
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
    /** 一覧とメタ情報に使う短い紹介文 */
    shortDescription: text("short_description"),
    description: text("description"),
    breweryId: integer("brewery_id")
      .notNull()
      .references(() => breweries.id),
    styleId: integer("style_id").references(() => beerStyles.id),
    /** 「その他」のスタイルを選んだときの、スタイルの名前 */
    customStyleText: text("custom_style_text"),
    abv: real("abv"),
    ibu: integer("ibu"),
    /** 写真の R2 のキー */
    imageKey: text("image_key"),
    amazonUrl: text("amazon_url"),
    rakutenUrl: text("rakuten_url"),
    officialUrl: text("official_url"),
    otherShopUrl: text("other_shop_url"),
    status: text("status", { enum: REVIEW_STATUSES }).notNull().default("approved"),
    submittedBy: text("submitted_by").references(() => users.id),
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
  ],
);

export type Beer = typeof beers.$inferSelect;
