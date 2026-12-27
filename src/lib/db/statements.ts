// Drizzle で文を組み立てて、実行はほかに任せるための道具。
// データを入れる文（マスターデータなど）を、テーブルの定義（src/lib/db/schema/）に沿った型で書くために使う。
// 組み立てた文は、D1 の batch（テスト）か、cf d1 raw（scripts/db.ts）に渡して実行する。

import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import type { SqlValue, Statement } from "#/lib/sql.ts";

/** 文を組み立てるためだけの Drizzle。どこにもつながっていないので、実行はできない */
export const sqlBuilder = drizzle(async () => {
  throw new Error("sqlBuilder は文を組み立てるだけで、実行には使えない");
});

function toSqlValue(value: unknown): SqlValue {
  if (value === null || typeof value === "string" || typeof value === "number") {
    return value;
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  throw new Error(`SQL の値にできない: ${String(value)}`);
}

/** Drizzle で組み立てた文を、Statement（? つきの SQL と値）にする */
export function toStatement(query: { toSQL(): { sql: string; params: Array<unknown> } }): Statement {
  const { sql, params } = query.toSQL();
  return { sql, params: params.map(toSqlValue) };
}

/**
 * 「なければ足し、あれば、入れようとした値に合わせる」ときの、onConflictDoUpdate の set。id 以外の全部の列を合わせる
 */
export function excludedColumns(table: SQLiteTable): Record<string, SQL> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([key]) => key !== "id")
      .map(([key, column]) => [key, sql.raw(`excluded.\`${column.name}\``)]),
  );
}
