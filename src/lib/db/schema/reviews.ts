import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { beers } from "#/lib/db/schema/beers.ts";
import { createdAt, SCALE_MAX, SCALE_MIN, scaleOrNull, serialId, updatedAt } from "#/lib/db/schema/columns.ts";
import { users } from "#/lib/db/schema/users.ts";

/** レビュー */
export const reviews = sqliteTable(
  "reviews",
  {
    id: serialId(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    beerId: integer("beer_id")
      .notNull()
      .references(() => beers.id),
    /** 評価の星（1〜5） */
    rating: integer("rating").notNull(),
    bitterness: integer("bitterness"),
    sweetness: integer("sweetness"),
    body: integer("body"),
    aroma: integer("aroma"),
    sourness: integer("sourness"),
    comment: text("comment"),
    /** 写真の R2 のキー */
    imageKey: text("image_key"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("reviews_beer_id_idx").on(table.beerId),
    index("reviews_user_id_idx").on(table.userId),
    check(
      "reviews_rating_check",
      sql`${table.rating} BETWEEN ${sql.raw(String(SCALE_MIN))} AND ${sql.raw(String(SCALE_MAX))}`,
    ),
    check("reviews_bitterness_check", scaleOrNull(table.bitterness)),
    check("reviews_sweetness_check", scaleOrNull(table.sweetness)),
    check("reviews_body_check", scaleOrNull(table.body)),
    check("reviews_aroma_check", scaleOrNull(table.aroma)),
    check("reviews_sourness_check", scaleOrNull(table.sourness)),
  ],
);

/** お気に入りのビール。1 人につき、同じビールは 1 つ */
export const beerFavorites = sqliteTable(
  "beer_favorites",
  {
    id: serialId(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    beerId: integer("beer_id")
      .notNull()
      .references(() => beers.id),
    createdAt: createdAt(),
  },
  (table) => [
    unique("beer_favorites_user_id_beer_id_unique").on(table.userId, table.beerId),
    index("beer_favorites_beer_id_idx").on(table.beerId),
  ],
);

export type Review = typeof reviews.$inferSelect;
export type BeerFavorite = typeof beerFavorites.$inferSelect;
