// テーブルの定義（src/lib/db/schema/）と、マイグレーション（migrations/）のずれを見つける。
// 定義を変えたのにマイグレーションを作り忘れると、型の検査もほかのテストも通ったまま、D1 の表だけが古いままになる。
// 写しに向けて drizzle-kit generate を動かし、「変更なし」と言われて、新しいファイルもできなければ、ずれていない。

import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/** drizzle-kit が、定義とマイグレーションに差がないときに出す言葉 */
const NO_CHANGES = "No schema changes";

/**
 * 表を消す文（表を作り直すときにも出る）を含むマイグレーションに、人が書き足す目印。
 * D1 では、参照されている表を消すと、ON DELETE cascade の参照元の行も消える（tests/worker/schema.test.ts）。
 * 参照元がないか、退避して戻す文を足したことを確かめてから、この 1 行を足す
 */
const DROP_CHECKED = "-- 表を消す文を確かめた：";

/** フォルダの中のファイルを、下のフォルダも含めて並べる */
function filesIn(dir: string): Array<string> {
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).sort();
}

describe("テーブルの定義とマイグレーション", () => {
  it("定義を変えたら、マイグレーションも作ってある（dip db generate）", () => {
    const copy = mkdtempSync(join(tmpdir(), "beer-link-migrations-"));
    try {
      cpSync("migrations", copy, { recursive: true });
      const before = filesIn(copy);
      const result = spawnSync("npx", ["drizzle-kit", "generate"], {
        // drizzle-kit は out を、動かした場所からの相対パスとして読む（絶対パスは読めない）
        env: { ...process.env, DRIZZLE_OUT: relative(process.cwd(), copy) },
        stdio: ["ignore", "pipe", "pipe"],
        encoding: "utf8",
        timeout: 60_000,
      });
      const output = `${result.stdout}\n${result.stderr}`;
      // drizzle-kit は、失敗しても終了コードが 0 のことがある。「変更なし」と言ったことまで確かめる
      expect(result.status, output).toBe(0);
      expect(output, "テーブルの定義とマイグレーションがずれている。dip db generate で作る").toContain(NO_CHANGES);
      expect(filesIn(copy), "テーブルの定義とマイグレーションがずれている。dip db generate で作る").toEqual(before);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  }, 90_000);

  it("表を消す文があるマイグレーションは、参照元の行が消えないことを確かめてある", () => {
    const unchecked = readdirSync("migrations")
      .filter((name) => name.endsWith(".sql"))
      .filter((name) => {
        const sql = readFileSync(join("migrations", name), "utf8");
        return /\bDROP TABLE\b/i.test(sql) && !sql.includes(DROP_CHECKED);
      });
    expect(unchecked, `参照元を退避する文が要るかを確かめて、「${DROP_CHECKED}<確かめたこと>」の行を足す（CLAUDE.md）`).toEqual([]);
  });

  it("マイグレーションのファイルが 1 つはある", () => {
    expect(readdirSync("migrations").filter((name) => name.endsWith(".sql")).length).toBeGreaterThan(0);
  });
});
