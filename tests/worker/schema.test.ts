// 表の制約（src/lib/db/schema/ から作った migrations/）。書き込むときの、最後の守り。

import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("都道府県", () => {
  it("同じ名前は 2 つ入らない", async () => {
    await expect(env.DB.prepare("INSERT INTO prefectures (id, name) VALUES (100, '東京都')").run()).rejects.toThrow();
  });

  it("名前のないものは入らない", async () => {
    await expect(env.DB.prepare("INSERT INTO prefectures (id, name) VALUES (101, NULL)").run()).rejects.toThrow();
  });

  it("同じ id は 2 つ入らない", async () => {
    await expect(env.DB.prepare("INSERT INTO prefectures (id, name) VALUES (1, '北海道2')").run()).rejects.toThrow();
  });
});

async function run(sql: string): Promise<void> {
  await env.DB.prepare(sql).run();
}

async function count(sql: string): Promise<number> {
  const row = await env.DB.prepare(sql).first<{ n: number }>();
  return row?.n ?? 0;
}

describe("ビール・ブルワリー・スタイル", () => {
  it("同じ名前のビールは、ブルワリーが違えば入る。同じブルワリーには入らない", async () => {
    await run("INSERT INTO breweries (id, name) VALUES (1, 'A 醸造'), (2, 'B 醸造')");
    await run("INSERT INTO beers (name, brewery_id) VALUES ('IPA', 1)");
    await run("INSERT INTO beers (name, brewery_id) VALUES ('IPA', 2)");
    await expect(run("INSERT INTO beers (name, brewery_id) VALUES ('IPA', 1)")).rejects.toThrow();
  });

  it("ないブルワリーのビールは入らない（外部キーが効いている）", async () => {
    await expect(run("INSERT INTO beers (name, brewery_id) VALUES ('どこにもない', 999)")).rejects.toThrow();
  });

  it("ビールのあるブルワリーは消せない", async () => {
    await expect(run("DELETE FROM breweries WHERE id = 1")).rejects.toThrow();
  });

  it("決めた値でない状態は入らない", async () => {
    await expect(run("INSERT INTO breweries (name, status) VALUES ('C 醸造', 'draft')")).rejects.toThrow();
  });

  it("スタイルの味は、0（ない）〜5 か空だけ", async () => {
    await run("INSERT INTO beer_styles (id, name, bitterness) VALUES (1, 'ピルスナー', 5)");
    await run("INSERT INTO beer_styles (id, name) VALUES (2, 'ヴァイツェン')");
    await run("INSERT INTO beer_styles (id, name, bitterness) VALUES (3, 'ランビック', 0)");
    await expect(run("INSERT INTO beer_styles (name, bitterness) VALUES ('強すぎ', 6)")).rejects.toThrow();
    await expect(run("INSERT INTO beer_styles (name, sourness) VALUES ('負の数', -1)")).rejects.toThrow();
  });

  it("短い紹介文は 100 文字まで", async () => {
    await run(`INSERT INTO breweries (name, short_description) VALUES ('D 醸造', '${"あ".repeat(100)}')`);
    await expect(run(`INSERT INTO breweries (name, short_description) VALUES ('E 醸造', '${"あ".repeat(101)}')`)).rejects.toThrow();
  });

  it("スタイルを消すと、別名と関係も消える", async () => {
    await run("INSERT INTO beer_style_other_names (style_id, name) VALUES (2, '白ビール')");
    await run("INSERT INTO beer_style_relations (style_id, related_style_id, relation_type) VALUES (1, 2, 1)");
    await run("DELETE FROM beer_styles WHERE id = 2");
    expect(await count("SELECT count(*) AS n FROM beer_style_other_names")).toBe(0);
    expect(await count("SELECT count(*) AS n FROM beer_style_relations")).toBe(0);
  });

  it("消したビールの番号は、使い回さない（古い URL が別のビールを指さないように）", async () => {
    await run("INSERT INTO beers (id, name, brewery_id) VALUES (50, '消すビール', 2)");
    await run("DELETE FROM beers WHERE id = 50");
    await run("INSERT INTO beers (name, brewery_id) VALUES ('次のビール', 2)");
    expect(await count("SELECT id AS n FROM beers WHERE name = '次のビール'")).toBe(51);
  });
});

describe("レビューとお気に入り", () => {
  it("評価の星は 1〜5", async () => {
    await run("INSERT INTO users (id, email) VALUES ('u1', 'u1@example.com')");
    const beerId = await count("SELECT id AS n FROM beers WHERE name = 'IPA' AND brewery_id = 1");
    await run(`INSERT INTO reviews (user_id, beer_id, rating) VALUES ('u1', ${beerId}, 5)`);
    await expect(run(`INSERT INTO reviews (user_id, beer_id, rating) VALUES ('u1', ${beerId}, 6)`)).rejects.toThrow();
    await expect(run(`INSERT INTO reviews (user_id, beer_id, rating) VALUES ('u1', ${beerId}, 0)`)).rejects.toThrow();
  });

  it("同じビールを、2 回お気に入りにはできない", async () => {
    const beerId = await count("SELECT id AS n FROM beers WHERE name = 'IPA' AND brewery_id = 1");
    await run(`INSERT INTO beer_favorites (user_id, beer_id) VALUES ('u1', ${beerId})`);
    await expect(run(`INSERT INTO beer_favorites (user_id, beer_id) VALUES ('u1', ${beerId})`)).rejects.toThrow();
  });

  it("同じメールアドレスの会員は 2 人入らない", async () => {
    await expect(run("INSERT INTO users (id, email) VALUES ('u2', 'u1@example.com')")).rejects.toThrow();
  });
});

// drizzle-kit は、列の型や制約を変えるとき、表を作り直すマイグレーションを作る
// （PRAGMA foreign_keys=OFF → 新しい表を作る → 写す → 古い表を消す → 名前を変える → PRAGMA foreign_keys=ON）。
// D1 では PRAGMA foreign_keys=OFF が効かないので、古い表を消すときに、ON DELETE cascade の参照元の行まで消える。
// だから、参照されている表を作り直すマイグレーションは、参照元を退避する文を足してから当てる（CLAUDE.md の「スキーマ変更時の手順」）。
describe("表を作り直すマイグレーション", () => {
  /** drizzle-kit が作るのと同じ並びの文。beer_styles を、同じ形で作り直す */
  async function recreateBeerStyles(): Promise<Array<string>> {
    const columns = (await env.DB.prepare("SELECT name FROM pragma_table_info('beer_styles')").all<{ name: string }>()).results
      .map((column) => `\`${column.name}\``)
      .join(", ");
    const created = await env.DB.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'beer_styles'").first<{ sql: string }>();
    const createNew = created!.sql
      .replace(/^CREATE TABLE [`"]?beer_styles[`"]?/, "CREATE TABLE `__new_beer_styles`")
      .replaceAll('"beer_styles".', '"__new_beer_styles".');
    return [
      "PRAGMA foreign_keys=OFF",
      createNew,
      `INSERT INTO \`__new_beer_styles\` (${columns}) SELECT ${columns} FROM \`beer_styles\``,
      "DROP TABLE `beer_styles`",
      "ALTER TABLE `__new_beer_styles` RENAME TO `beer_styles`",
      "PRAGMA foreign_keys=ON",
      "CREATE UNIQUE INDEX `beer_styles_name_unique` ON `beer_styles` (`name`)",
    ];
  }

  async function batch(statements: Array<string>): Promise<void> {
    await env.DB.batch(statements.map((statement) => env.DB.prepare(statement)));
  }

  it("そのまま当てると、参照元の行（ON DELETE cascade）が消える", async () => {
    await run("INSERT INTO beer_styles (id, name) VALUES (10, 'スタウト')");
    await run("INSERT INTO beer_style_other_names (style_id, name) VALUES (10, '黒ビール')");

    await batch(await recreateBeerStyles());

    expect(await count("SELECT count(*) AS n FROM beer_styles WHERE id = 10")).toBe(1);
    // ここが 1 になったら、D1 の動きが変わっている。退避の決まり（CLAUDE.md）を見直してよい
    expect(await count("SELECT count(*) AS n FROM beer_style_other_names WHERE style_id = 10")).toBe(0);
  });

  it("参照元を退避してから作り直して、戻せば、残る", async () => {
    await run("INSERT INTO beer_style_other_names (id, style_id, name) VALUES (20, 10, '黒ビール')");
    await run("INSERT INTO beer_style_relations (id, style_id, related_style_id, relation_type) VALUES (20, 10, 1, 1)");

    await batch([
      "CREATE TABLE `__keep_beer_style_other_names` AS SELECT * FROM `beer_style_other_names`",
      "CREATE TABLE `__keep_beer_style_relations` AS SELECT * FROM `beer_style_relations`",
      ...(await recreateBeerStyles()),
      "INSERT INTO `beer_style_other_names` SELECT * FROM `__keep_beer_style_other_names`",
      "INSERT INTO `beer_style_relations` SELECT * FROM `__keep_beer_style_relations`",
      "DROP TABLE `__keep_beer_style_other_names`",
      "DROP TABLE `__keep_beer_style_relations`",
    ]);

    expect(await count("SELECT count(*) AS n FROM beer_style_other_names WHERE id = 20")).toBe(1);
    expect(await count("SELECT count(*) AS n FROM beer_style_relations WHERE id = 20")).toBe(1);
    // 参照（ビール → スタイルのような、cascade でないもの）は、作り直しのあとも効いている
    await expect(run("INSERT INTO beer_style_other_names (style_id, name) VALUES (999, 'どこにもない')")).rejects.toThrow();
  });
});
