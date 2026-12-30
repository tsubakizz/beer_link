import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * 都道府県。ブルワリーの所在地に使う。
 * id は都道府県コード（1〜47）。中身はマスターデータ（src/lib/db/master.ts）で、dip db seed で入れる
 */
export const prefectures = sqliteTable("prefectures", {
  id: integer("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export type Prefecture = typeof prefectures.$inferSelect;
