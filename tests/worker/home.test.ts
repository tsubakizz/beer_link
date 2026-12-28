// トップページに出すもの（src/lib/db/home.ts）。公開のものだけを数え、新しい順・多い順に並べる。

import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb } from "#/lib/db/client.ts";
import { getHomeContent } from "#/lib/db/home.ts";

const db = createDb(env.DB);

beforeAll(async () => {
  await env.DB.batch(
    [
      "INSERT INTO breweries (id, name, prefecture_id, status) VALUES (1, 'うみ醸造', 13, 'approved'), (2, '申請中の醸造所', 27, 'pending'), (3, 'やま醸造', 1, 'approved')",
      `INSERT INTO beer_styles (id, name, status, srm_min, srm_max) VALUES
        (1, 'IPA', 'approved', 6, 14), (2, 'その他', 'approved', NULL, NULL), (3, '申請中のスタイル', 'pending', NULL, NULL),
        (4, 'ビールのないスタイル', 'approved', NULL, NULL), (5, 'スタウト', 'approved', 25, 40)`,
      `INSERT INTO beers (id, name, brewery_id, style_id, status, created_at) VALUES
        (1, 'うみの IPA', 1, 1, 'approved', 1000),
        (2, 'うみのその他', 1, 2, 'approved', 3000),
        (3, '申請中のビール', 1, 1, 'pending', 9000),
        (4, '申請中の醸造所のビール', 2, 1, 'approved', 9000),
        (5, 'やまの IPA', 3, 1, 'approved', 2000),
        (6, 'やまのスタウト', 3, 5, 'approved', 2000),
        (7, '申請中のスタイルのビール', 3, 3, 'approved', 500)`,
      "INSERT INTO users (id, email, display_name) VALUES ('u1', 'u1@example.com', 'ひとりめ'), ('u2', 'u2@example.com', NULL)",
      `INSERT INTO reviews (id, user_id, beer_id, rating, comment, created_at) VALUES
        (1, 'u1', 1, 4, 'おいしい', 1000), (2, 'u2', 5, 5, NULL, 3000), (3, 'u1', 6, 3, 'こい', 2000),
        (4, 'u1', 5, 2, 'にがい', 500), (5, 'u2', 4, 1, '出ないはず', 9000)`,
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("トップページに出すもの", () => {
  it("数は、公開のものだけ。「その他」は、スタイルに数えない", async () => {
    const { counts } = await getHomeContent(db);
    expect(counts).toEqual({ beers: 5, breweries: 2, styles: 3, reviews: 4 });
  });

  it("ビールは、足した日の新しい順（同じ日なら、番号の大きい順）。申請中のもの・申請中のブルワリーのものは出ない", async () => {
    const { newBeers } = await getHomeContent(db);
    expect(newBeers.map((beer) => beer.name)).toEqual(["うみのその他", "やまのスタウト", "やまの IPA", "うみの IPA", "申請中のスタイルのビール"]);
    // グラスの絵に使う、スタイルの色。公開でないスタイルは、付かない
    expect(newBeers[1]?.style).toEqual({ id: 5, name: "スタウト", srmMin: 25, srmMax: 40 });
    expect(newBeers[4]?.style).toBeNull();
  });

  it("レビューは、新しい順に 3 件。公開でないビールのものは出ない", async () => {
    const { newReviews } = await getHomeContent(db);
    expect(newReviews.map((review) => [review.beer.name, review.rating, review.user.displayName])).toEqual([
      ["やまの IPA", 5, null],
      ["やまのスタウト", 3, "ひとりめ"],
      ["うみの IPA", 4, "ひとりめ"],
    ]);
  });

  it("スタイルは、公開のビールの多い順。ビールのないもの・「その他」・申請中のものは出ない", async () => {
    const { popularStyles } = await getHomeContent(db);
    expect(popularStyles).toEqual([
      { id: 1, name: "IPA", srmMin: 6, srmMax: 14, beerCount: 2 },
      { id: 5, name: "スタウト", srmMin: 25, srmMax: 40, beerCount: 1 },
    ]);
  });

  it("都道府県は、公開のブルワリーのある所だけ", async () => {
    const { prefectures } = await getHomeContent(db);
    expect(prefectures.map((prefecture) => prefecture.id)).toEqual([1, 13]);
  });
});
