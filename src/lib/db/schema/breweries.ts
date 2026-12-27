import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import {
  createdAt,
  maxLengthOrNull,
  oneOf,
  REVIEW_STATUSES,
  serialId,
  SHORT_DESCRIPTION_MAX,
  updatedAt,
} from "#/lib/db/schema/columns.ts";
import { prefectures } from "#/lib/db/schema/prefectures.ts";
import { users } from "#/lib/db/schema/users.ts";

/** ブルワリー（醸造所） */
export const breweries = sqliteTable(
  "breweries",
  {
    id: serialId(),
    name: text("name").notNull().unique(),
    /** 一覧とメタ情報に使う短い紹介文 */
    shortDescription: text("short_description"),
    description: text("description"),
    prefectureId: integer("prefecture_id").references(() => prefectures.id),
    address: text("address"),
    websiteUrl: text("website_url"),
    /**
     * ロゴの R2 のキー。公式サイトからは取らない。許可が出たものだけ、管理画面から上げる（プランの §7）。
     * 旧版にあった 8 件は、移すときに外した
     */
    imageKey: text("image_key"),
    /** 公式ショップ。Web サイトとは別に持つ。「このブルワリーのビールを購入」の公式のボタンは、こちらを指す */
    officialShopUrl: text("official_shop_url"),
    amazonUrl: text("amazon_url"),
    rakutenUrl: text("rakuten_url"),
    otherShopUrl: text("other_shop_url"),
    status: text("status", { enum: REVIEW_STATUSES }).notNull().default("approved"),
    /** 申請した会員。管理画面で足したものと、旧版から移したものは空 */
    submittedBy: text("submitted_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("breweries_prefecture_id_idx").on(table.prefectureId),
    check("breweries_short_description_check", maxLengthOrNull(table.shortDescription, SHORT_DESCRIPTION_MAX)),
    check("breweries_status_check", oneOf(table.status, REVIEW_STATUSES)),
  ],
);

export type Brewery = typeof breweries.$inferSelect;
