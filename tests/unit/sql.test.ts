// SQL の文をコマンドに渡せる形にする（src/lib/sql.ts）と、Drizzle で組み立てた文（src/lib/db/statements.ts・master.ts）。

import { describe, expect, it } from "vitest";
import { masterStatements, PREFECTURE_NAMES } from "#/lib/db/master.ts";
import { prefectures } from "#/lib/db/schema/index.ts";
import { sqlBuilder, toStatement } from "#/lib/db/statements.ts";
import { inlineSql, sqlBatches } from "#/lib/sql.ts";

describe("値を埋め込んだ SQL", () => {
  it("文字列は ' で囲み、数と NULL はそのまま入れる", () => {
    expect(inlineSql({ sql: "INSERT INTO t (a, b, c) VALUES (?, ?, ?)", params: ["東京都", 13, null] })).toBe(
      "INSERT INTO t (a, b, c) VALUES ('東京都', 13, NULL)",
    );
  });

  it("文字列の中の ' は重ねて逃がす（文を途中で終わらせない）", () => {
    expect(inlineSql({ sql: "INSERT INTO t (a) VALUES (?)", params: ["O'Hara'); DROP TABLE t; --"] })).toBe(
      "INSERT INTO t (a) VALUES ('O''Hara''); DROP TABLE t; --')",
    );
  });

  it("? の数と値の数が合わなければ止める", () => {
    expect(() => inlineSql({ sql: "VALUES (?, ?)", params: [1] })).toThrow("値が足りない");
    expect(() => inlineSql({ sql: "VALUES (?)", params: [1, 2] })).toThrow("値が多すぎる");
  });

  it("数でない数（NaN・無限大）は入れない", () => {
    expect(() => inlineSql({ sql: "VALUES (?)", params: [Number.NaN] })).toThrow();
    expect(() => inlineSql({ sql: "VALUES (?)", params: [Number.POSITIVE_INFINITY] })).toThrow();
  });
});

describe("cf d1 raw --batch に渡す JSON", () => {
  it("順番を変えずに、上限を超えないように分ける", () => {
    const statements = ["SELECT 1", "SELECT 2", "SELECT 3"];
    const one = JSON.stringify({ sql: "SELECT 1" }).length;
    const batches = sqlBatches(statements, one * 2 + 4);
    expect(batches.map((batch) => JSON.parse(batch))).toEqual([[{ sql: "SELECT 1" }, { sql: "SELECT 2" }], [{ sql: "SELECT 3" }]]);
    for (const batch of batches) {
      expect(new TextEncoder().encode(batch).length).toBeLessThanOrEqual(one * 2 + 4);
    }
  });

  it("全部が入るなら 1 つにまとめる。文がなければ何も作らない", () => {
    expect(sqlBatches(["SELECT 1", "SELECT 2"], 90_000)).toEqual(['[{"sql":"SELECT 1"},{"sql":"SELECT 2"}]']);
    expect(sqlBatches([], 90_000)).toEqual([]);
  });

  it("1 つの文が上限より大きければ止める", () => {
    expect(() => sqlBatches([`SELECT '${"x".repeat(200)}'`], 100)).toThrow("大きすぎる");
  });
});

describe("Drizzle で組み立てた文", () => {
  it("テーブルの定義から、? つきの SQL と値を作る（実行はしない）", () => {
    const statement = toStatement(sqlBuilder.insert(prefectures).values({ id: 13, name: "東京都" }));
    expect(statement.params).toEqual([13, "東京都"]);
    expect(inlineSql(statement)).toContain("(13, '東京都')");
  });

  it("マスターデータは、都道府県の数だけの文になり、値がすべて埋まる", () => {
    const statements = masterStatements();
    expect(statements).toHaveLength(PREFECTURE_NAMES.length);
    expect(statements).toHaveLength(47);
    expect(new Set(PREFECTURE_NAMES).size).toBe(47);
    const first = inlineSql(statements[0]!);
    expect(first).toContain("'北海道'");
    expect(first).not.toContain("?");
  });
});
