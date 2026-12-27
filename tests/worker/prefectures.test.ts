// 都道府県の読み出し（src/lib/db/prefectures.ts）と、マスターデータの入れ方（src/lib/db/master.ts）。
// テーブルの定義 → マイグレーション → D1 → Drizzle での読み出し、がひととおりつながっているのを確かめる。

import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createDb } from "#/lib/db/client.ts";
import { masterStatements, PREFECTURE_NAMES } from "#/lib/db/master.ts";
import { listPrefectures } from "#/lib/db/prefectures.ts";

describe("都道府県", () => {
  it("47 件を、都道府県コードの順に返す", async () => {
    const rows = await listPrefectures(createDb(env.DB));
    expect(rows).toHaveLength(47);
    expect(rows[0]).toEqual({ id: 1, name: "北海道" });
    expect(rows[12]).toEqual({ id: 13, name: "東京都" });
    expect(rows.at(-1)).toEqual({ id: 47, name: "沖縄県" });
    expect(rows.map((row) => row.name)).toEqual([...PREFECTURE_NAMES]);
  });
});

describe("マスターデータ", () => {
  it("もう一度入れても、増えも変わりもしない", async () => {
    const db = createDb(env.DB);
    const before = await listPrefectures(db);
    await env.DB.batch(masterStatements().map(({ sql, params }) => env.DB.prepare(sql).bind(...params)));
    expect(await listPrefectures(db)).toEqual(before);
  });

  it("名前が変わっていたら、一覧の名前に戻す", async () => {
    await env.DB.prepare("UPDATE prefectures SET name = '蝦夷' WHERE id = 1").run();
    await env.DB.batch(masterStatements().map(({ sql, params }) => env.DB.prepare(sql).bind(...params)));
    const row = await env.DB.prepare("SELECT name FROM prefectures WHERE id = 1").first<{ name: string }>();
    expect(row?.name).toBe("北海道");
  });
});
