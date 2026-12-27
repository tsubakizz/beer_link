// どの表でも同じ書き方にする列と、値の範囲。

import { sql, type SQL } from "drizzle-orm";
import { integer, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";

/**
 * 自動で振る番号。AUTOINCREMENT を付けて、消した行の番号を使い回さない
 * （番号は URL に出る。使い回すと、古い URL が別のものを指してしまう）
 */
export const serialId = () => integer("id").primaryKey({ autoIncrement: true });

/** 作った日時。秒（UNIX 時間）で持ち、コードでは Date で扱う */
export const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`);

/** 直した日時。Drizzle で更新すると、そのときの日時になる */
export const updatedAt = () =>
  integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`)
    .$onUpdate(() => new Date());

/** 申請の状態：申請中・公開・却下 */
export const REVIEW_STATUSES = ["pending", "approved", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** レビューの味の 5 段階（苦味・甘味・ボディ・香り・酸味）と、評価の星 */
export const SCALE_MIN = 1;
export const SCALE_MAX = 5;

/**
 * スタイルの味の段階。0（ない）から 5。
 * 旧版のデータが 0 を使っている（ランビックの苦味、ブリュット IPA の甘味など）
 */
export const STYLE_SCALE_MIN = 0;

/** 一覧とメタ情報に使う短い紹介文の長さ */
export const SHORT_DESCRIPTION_MAX = 100;

/** 「空か、min〜5」の制約の中身。min を書かなければ 1 */
export function scaleOrNull(column: AnySQLiteColumn, min: number = SCALE_MIN): SQL {
  return sql`${column} IS NULL OR ${column} BETWEEN ${sql.raw(String(min))} AND ${sql.raw(String(SCALE_MAX))}`;
}

/** 「空か、決めた長さまで」の制約の中身 */
export function maxLengthOrNull(column: AnySQLiteColumn, max: number): SQL {
  return sql`${column} IS NULL OR length(${column}) <= ${sql.raw(String(max))}`;
}

/** 「決めた値のどれか」の制約の中身 */
export function oneOf(column: AnySQLiteColumn, values: ReadonlyArray<string>): SQL {
  return sql`${column} IN (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`;
}
