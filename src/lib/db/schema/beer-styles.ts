import { sql } from "drizzle-orm";
import { check, index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import {
  createdAt,
  maxLengthOrNull,
  oneOf,
  REVIEW_STATUSES,
  scaleOrNull,
  serialId,
  SHORT_DESCRIPTION_MAX,
  STYLE_SCALE_MIN,
  updatedAt,
} from "#/lib/db/schema/columns.ts";
import { users } from "#/lib/db/schema/users.ts";

/** ビアスタイル */
export const beerStyles = sqliteTable(
  "beer_styles",
  {
    id: serialId(),
    name: text("name").notNull().unique(),
    /** 一覧に出す短い紹介文 */
    shortDescription: text("short_description"),
    description: text("description"),
    // 味は 0（ない）〜5
    bitterness: integer("bitterness"),
    sweetness: integer("sweetness"),
    body: integer("body"),
    aroma: integer("aroma"),
    sourness: integer("sourness"),
    history: text("history"),
    origin: text("origin"),
    abvMin: real("abv_min"),
    abvMax: real("abv_max"),
    ibuMin: integer("ibu_min"),
    ibuMax: integer("ibu_max"),
    srmMin: integer("srm_min"),
    srmMax: integer("srm_max"),
    servingTempMin: integer("serving_temp_min"),
    servingTempMax: integer("serving_temp_max"),
    /**
     * 解説の本文（ひとことで、見た目・香り・味わい・飲み口、原料、似たスタイルとの違い、代表的な銘柄、合う料理、よくある質問、分類、出典）。
     * 正は data/styles/<名前>.yaml。取り込み（dip data import）が、まるごと入れ替える。形は src/lib/style-guide.ts。
     * 制約（JSON として読めること）は付けていない：付けると表の作り直しになる。読む側（readStyleGuide）が、形の違うものを飛ばす
     */
    guide: text("guide", { mode: "json" }).$type<unknown>(),
    status: text("status", { enum: REVIEW_STATUSES }).notNull().default("approved"),
    /** 申請した会員。管理画面で足したものと、旧版から移したものは空 */
    submittedBy: text("submitted_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("beer_styles_short_description_check", maxLengthOrNull(table.shortDescription, SHORT_DESCRIPTION_MAX)),
    check("beer_styles_bitterness_check", scaleOrNull(table.bitterness, STYLE_SCALE_MIN)),
    check("beer_styles_sweetness_check", scaleOrNull(table.sweetness, STYLE_SCALE_MIN)),
    check("beer_styles_body_check", scaleOrNull(table.body, STYLE_SCALE_MIN)),
    check("beer_styles_aroma_check", scaleOrNull(table.aroma, STYLE_SCALE_MIN)),
    check("beer_styles_sourness_check", scaleOrNull(table.sourness, STYLE_SCALE_MIN)),
    check("beer_styles_status_check", oneOf(table.status, REVIEW_STATUSES)),
  ],
);

/** ビアスタイルの別名 */
export const beerStyleOtherNames = sqliteTable(
  "beer_style_other_names",
  {
    id: serialId(),
    styleId: integer("style_id")
      .notNull()
      .references(() => beerStyles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("beer_style_other_names_style_id_idx").on(table.styleId)],
);

/** スタイルどうしの関係の種類。値は旧版と同じ */
export const STYLE_RELATION = {
  /** 兄弟（同じグループの別のスタイル） */
  sibling: 1,
  /** 親（上位のスタイル） */
  parent: 2,
  /** 子（下位のスタイル） */
  child: 3,
} as const;

/** ビアスタイルどうしの関係 */
export const beerStyleRelations = sqliteTable(
  "beer_style_relations",
  {
    id: serialId(),
    styleId: integer("style_id")
      .notNull()
      .references(() => beerStyles.id, { onDelete: "cascade" }),
    relatedStyleId: integer("related_style_id")
      .notNull()
      .references(() => beerStyles.id, { onDelete: "cascade" }),
    relationType: integer("relation_type").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("beer_style_relations_style_id_idx").on(table.styleId),
    index("beer_style_relations_related_style_id_idx").on(table.relatedStyleId),
    check(
      "beer_style_relations_type_check",
      sql`${table.relationType} IN (${sql.raw(Object.values(STYLE_RELATION).join(", "))})`,
    ),
  ],
);

export type BeerStyle = typeof beerStyles.$inferSelect;
export type BeerStyleOtherName = typeof beerStyleOtherNames.$inferSelect;
export type BeerStyleRelation = typeof beerStyleRelations.$inferSelect;
