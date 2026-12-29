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
// D1 では PRAGMA foreign_keys=OFF が効かないので、古い表を消す所で、その表を参照している行が問題になる。
// - ON DELETE cascade の参照元の行は、一緒に消える
// - cascade でない参照元の行があると、外部キーの違反になって、マイグレーションが止まる
// だから、参照されている表を作り直すマイグレーションは、そのまま当てずに、手で書き直す（CLAUDE.md の「スキーマ変更時の手順」）。
describe("表を作り直すマイグレーション", () => {
  /** drizzle-kit が作るのと同じ並びの文。表を、同じ形で作り直す（索引も作り直す） */
  async function recreate(table: string): Promise<Array<string>> {
    const columns = (await env.DB.prepare(`SELECT name FROM pragma_table_info('${table}')`).all<{ name: string }>()).results
      .map((column) => `\`${column.name}\``)
      .join(", ");
    const created = await env.DB.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").bind(table).first<{ sql: string }>();
    const indexes = (
      await env.DB.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL")
        .bind(table)
        .all<{ sql: string }>()
    ).results.map((index) => index.sql);
    const createNew = created!.sql
      .replace(new RegExp(`^CREATE TABLE [\`"]?${table}[\`"]?`), `CREATE TABLE \`__new_${table}\``)
      .replaceAll(`"${table}".`, `"__new_${table}".`);
    return [
      "PRAGMA foreign_keys=OFF",
      createNew,
      `INSERT INTO \`__new_${table}\` (${columns}) SELECT ${columns} FROM \`${table}\``,
      `DROP TABLE \`${table}\``,
      `ALTER TABLE \`__new_${table}\` RENAME TO \`${table}\``,
      "PRAGMA foreign_keys=ON",
      ...indexes,
    ];
  }

  const recreateBeerStyles = () => recreate("beer_styles");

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

  it("cascade でない参照元（ブルワリーのビールなど）があると、drizzle-kit の並びのままでは止まる", async () => {
    await run("INSERT INTO users (id, email) VALUES ('rebuild', 'rebuild@example.com')");
    await run("INSERT INTO breweries (id, name) VALUES (50, '作り直す醸造')");
    await run("INSERT INTO beers (id, name, brewery_id, style_id) VALUES (50, '作り直すビール', 50, 10)");
    await run("INSERT INTO reviews (user_id, beer_id, rating) VALUES ('rebuild', 50, 4)");
    await run("INSERT INTO beer_favorites (user_id, beer_id) VALUES ('rebuild', 50)");

    // 古い表を消す所で、外部キーの違反になる
    await expect(batch(await recreate("breweries"))).rejects.toThrow(/FOREIGN KEY constraint failed/);
    await expect(batch(await recreate("beers"))).rejects.toThrow(/FOREIGN KEY constraint failed/);
    // 確かめを、まとまりの終わりまで待たせる（頭に PRAGMA defer_foreign_keys = true を足す）だけでも、通らない。別の名前の表（__new_…）に
    // 写した行は、違反の数を減らさないので、終わりで止まる。手元の D1 では、それが内部エラー（internal error）になって D1 が立ち上がり直し、
    // 流すたびにエラーのログが出るので、テストには入れていない（2026-12-28 に確かめた）

    // まとまりごと取り消されている（行は残り、作りかけの表は残らない）
    expect(await count("SELECT count(*) AS n FROM breweries WHERE id = 50")).toBe(1);
    expect(await count("SELECT count(*) AS n FROM beers WHERE id = 50")).toBe(1);
    expect(await count("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE '\\_\\_new%' ESCAPE '\\'")).toBe(0);
  });

  // migrations/0008_data_checks.sql が、この 2 つの表を作り直す。D1 で通る並び（確かめを終わりまで待たせる → 退避 → 消す →
  // 同じ名前で作る → 戻す）に書き直してある。そのマイグレーションそのものを、データの入った D1 に、もう一度当てて確かめる
  // （同じ形に作り直すだけなので、何度当ててもよい）。0008 よりあとに、この 2 つの表へ足した列は、0008 の知らない列なので、
  // 先に外しておき、終わったら、足したマイグレーションを当て直す。列を足したら、下の ADDED_LATER にも足す
  const ADDED_LATER = [{ migration: "0010_", drop: "ALTER TABLE beers DROP COLUMN supplement" }];
  it("書き直したマイグレーション（0008）は、データが入っていても通り、行も、参照も、番号の続きも残る", async () => {
    const migration = env.TEST_MIGRATIONS.find(({ name }) => name.startsWith("0008_"));
    expect(migration).toBeDefined();
    // いちばん大きい番号のものを、作り直しの前に消しておく（その番号が、作り直しのあとに使い回されないことを見る）
    await run("INSERT INTO breweries (id, name) VALUES (900, '消す醸造')");
    await run("DELETE FROM breweries WHERE id = 900");
    await run("INSERT INTO beers (id, name, brewery_id) VALUES (900, '消すビール', 50)");
    await run("DELETE FROM beers WHERE id = 900");
    await batch(ADDED_LATER.map(({ drop }) => drop));
    const schema = "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE '\\_%' ESCAPE '\\' ORDER BY name";
    const before = await env.DB.prepare(schema).all();

    await batch(migration!.queries);

    // 表の形も索引も、前と同じ。退避に使った表は残っていない
    expect((await env.DB.prepare(schema).all()).results).toEqual(before.results);
    expect(await count("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE '\\_\\_keep%' ESCAPE '\\'")).toBe(0);
    expect(await count("SELECT count(*) AS n FROM breweries WHERE id = 50")).toBe(1);
    expect(await count("SELECT count(*) AS n FROM beers WHERE id = 50 AND brewery_id = 50 AND style_id = 10")).toBe(1);
    expect(await count("SELECT count(*) AS n FROM reviews WHERE beer_id = 50")).toBe(1);
    expect(await count("SELECT count(*) AS n FROM beer_favorites WHERE beer_id = 50")).toBe(1);
    // 参照も、名前の一意も、作り直しのあとに効いている
    await expect(run("INSERT INTO beers (name, brewery_id) VALUES ('どこにもない', 999)")).rejects.toThrow();
    await expect(run("DELETE FROM breweries WHERE id = 50")).rejects.toThrow();
    await expect(run("DELETE FROM beers WHERE id = 50")).rejects.toThrow();
    await expect(run("INSERT INTO beers (name, brewery_id) VALUES ('作り直すビール', 50)")).rejects.toThrow();
    // 番号は、消したものの次から続く（sqlite_sequence を戻してある。戻す文がないと、いま残っている行の、最大の番号の次になる）
    await run("INSERT INTO breweries (name) VALUES ('作り直しのあとの醸造')");
    await run("INSERT INTO beers (name, brewery_id) VALUES ('作り直しのあとのビール', 50)");
    expect(await count("SELECT id AS n FROM breweries WHERE name = '作り直しのあとの醸造'")).toBe(901);
    expect(await count("SELECT id AS n FROM beers WHERE name = '作り直しのあとのビール'")).toBe(901);
    expect(await count("SELECT count(*) AS n FROM sqlite_sequence WHERE name IN ('breweries', 'beers')")).toBe(2);

    // あとから足した列を戻す（足したマイグレーションも、データの入った表に当たる）
    for (const { migration: prefix } of ADDED_LATER) {
      await batch(env.TEST_MIGRATIONS.find(({ name }) => name.startsWith(prefix))!.queries);
    }
    expect(await count("SELECT count(*) AS n FROM pragma_table_info('beers') WHERE name = 'supplement'")).toBe(1);
  });
});

describe("取り込みと出典の列", () => {
  it("提供の別・営業の状態は、決めた値だけ", async () => {
    await run("INSERT INTO breweries (id, name, operating_status) VALUES (60, '閉じた醸造', 'closed')");
    await expect(run("INSERT INTO breweries (name, operating_status) VALUES ('休みの醸造', 'paused')")).rejects.toThrow();
    await run("INSERT INTO beers (name, brewery_id, availability) VALUES ('定番のビール', 60, 'regular')");
    await run("INSERT INTO beers (name, brewery_id) VALUES ('分からないビール', 60)");
    await expect(run("INSERT INTO beers (name, brewery_id, availability) VALUES ('いつものビール', 60, 'always')")).rejects.toThrow();
  });

  it("創業の年、緯度と経度は、ありうる範囲だけ", async () => {
    await run("INSERT INTO breweries (name, founded_year, latitude, longitude) VALUES ('古い醸造', 1550, 34.78, 135.41)");
    await expect(run("INSERT INTO breweries (name, founded_year) VALUES ('年のおかしい醸造', 20190)")).rejects.toThrow();
    await expect(run("INSERT INTO breweries (name, latitude) VALUES ('緯度のおかしい醸造', 135.41)")).rejects.toThrow();
    await expect(run("INSERT INTO breweries (name, longitude) VALUES ('経度のおかしい醸造', 334.78)")).rejects.toThrow();
  });

  it("JAN コードは、8 桁か 13 桁の数字だけ", async () => {
    await run("INSERT INTO beers (name, brewery_id, jan_code) VALUES ('13 桁', 60, '4901234567894')");
    await run("INSERT INTO beers (name, brewery_id, jan_code) VALUES ('8 桁', 60, '49123456')");
    await expect(run("INSERT INTO beers (name, brewery_id, jan_code) VALUES ('12 桁', 60, '490123456789')")).rejects.toThrow();
    await expect(run("INSERT INTO beers (name, brewery_id, jan_code) VALUES ('ハイフン', 60, '4901234-56789')")).rejects.toThrow();
  });

  it("出典は、JSON として読めるものだけ", async () => {
    await run(`INSERT INTO breweries (name, sources) VALUES ('出典のある醸造', '[{"url":"https://example.com/","fetched":"2026-12-28"}]')`);
    await expect(run("INSERT INTO breweries (name, sources) VALUES ('出典の壊れた醸造', '[{url')")).rejects.toThrow();
    await expect(run("INSERT INTO beers (name, brewery_id, sources) VALUES ('出典の壊れたビール', 60, 'https://example.com/')")).rejects.toThrow();
  });

  it("取り込み用の名前は、同じものを 2 つ持てない。付いていないものは、いくつあってもよい", async () => {
    await run("INSERT INTO breweries (name, import_key) VALUES ('取り込んだ醸造', 'imported-brewery')");
    await expect(run("INSERT INTO breweries (name, import_key) VALUES ('別の醸造', 'imported-brewery')")).rejects.toThrow();
    await run("INSERT INTO beers (name, brewery_id, import_key) VALUES ('取り込んだビール', 60, 'imported-brewery/ipa')");
    await expect(run("INSERT INTO beers (name, brewery_id, import_key) VALUES ('別のビール', 60, 'imported-brewery/ipa')")).rejects.toThrow();
    expect(await count("SELECT count(*) AS n FROM breweries WHERE import_key IS NULL")).toBeGreaterThan(1);
  });
});
