import { check, index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import {
  betweenOrNull,
  createdAt,
  FOUNDED_YEAR_MAX,
  FOUNDED_YEAR_MIN,
  jsonOrNull,
  maxLengthOrNull,
  oneOf,
  OPERATING_STATUSES,
  REVIEW_STATUSES,
  serialId,
  SHORT_DESCRIPTION_MAX,
  updatedAt,
  type DataSource,
} from "#/lib/db/schema/columns.ts";
import { prefectures } from "#/lib/db/schema/prefectures.ts";
import { users } from "#/lib/db/schema/users.ts";

/** ブルワリー（醸造所） */
export const breweries = sqliteTable(
  "breweries",
  {
    id: serialId(),
    name: text("name").notNull().unique(),
    /** 読み（ひらがな）。並べ替えと、かなでの検索に使う */
    nameKana: text("name_kana"),
    /** 英語での名前 */
    nameEn: text("name_en"),
    /** 一覧とメタ情報に使う短い紹介文 */
    shortDescription: text("short_description"),
    description: text("description"),
    prefectureId: integer("prefecture_id").references(() => prefectures.id),
    address: text("address"),
    /** 緯度と経度（あとで地図に使う） */
    latitude: real("latitude"),
    longitude: real("longitude"),
    /** 創業した年（西暦） */
    foundedYear: integer("founded_year"),
    /** 営業しているか。閉業したブルワリーも、記録として残す */
    operatingStatus: text("operating_status", { enum: OPERATING_STATUSES }).notNull().default("open"),
    websiteUrl: text("website_url"),
    xUrl: text("x_url"),
    instagramUrl: text("instagram_url"),
    facebookUrl: text("facebook_url"),
    /**
     * ロゴの R2 のキー。公式サイトからは取らない。許可が出たものだけ、管理画面から上げる（プランの §7）。
     * 旧版にあった 8 件は、移すときに外した
     */
    imageKey: text("image_key"),
    /** ロゴを使う許可の記録（いつ、誰から、どの形で）。ロゴを上げるときに書く */
    imagePermission: text("image_permission"),
    /** 公式ショップ。Web サイトとは別に持つ。「このブルワリーのビールを購入」の公式のボタンは、こちらを指す */
    officialShopUrl: text("official_shop_url"),
    amazonUrl: text("amazon_url"),
    rakutenUrl: text("rakuten_url"),
    otherShopUrl: text("other_shop_url"),
    status: text("status", { enum: REVIEW_STATUSES }).notNull().default("approved"),
    /** 申請した会員。管理画面で足したものと、旧版から移したものは空 */
    submittedBy: text("submitted_by").references(() => users.id),
    /** 取り込み用の名前（data/breweries/<これ>.yaml）。URL には使わない。取り込みで入れたものと、取り込みでつないだものにだけ付く */
    importKey: text("import_key").unique(),
    /** 出典（確かめたページと、見た日） */
    sources: text("sources", { mode: "json" }).$type<Array<DataSource>>(),
    /** 出典と突き合わせて確かめた日（YYYY-MM-DD） */
    verifiedOn: text("verified_on"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("breweries_prefecture_id_idx").on(table.prefectureId),
    check("breweries_short_description_check", maxLengthOrNull(table.shortDescription, SHORT_DESCRIPTION_MAX)),
    check("breweries_status_check", oneOf(table.status, REVIEW_STATUSES)),
    check("breweries_operating_status_check", oneOf(table.operatingStatus, OPERATING_STATUSES)),
    check("breweries_founded_year_check", betweenOrNull(table.foundedYear, FOUNDED_YEAR_MIN, FOUNDED_YEAR_MAX)),
    check("breweries_latitude_check", betweenOrNull(table.latitude, -90, 90)),
    check("breweries_longitude_check", betweenOrNull(table.longitude, -180, 180)),
    check("breweries_sources_check", jsonOrNull(table.sources)),
  ],
);

export type Brewery = typeof breweries.$inferSelect;
