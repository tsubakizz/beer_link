// ブルワリーの読み出し（src/lib/db/breweries.ts）。

import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { parseBreweryFilters } from "#/lib/brewery-filters.ts";
import { getBreweryDetail, listBreweries, listBreweryPrefectures } from "#/lib/db/breweries.ts";
import { createDb } from "#/lib/db/client.ts";

const db = createDb(env.DB);
const list = (query = "") => listBreweries(db, parseBreweryFilters(new URLSearchParams(query)));
const names = async (query = "") => (await list(query)).breweries.map((brewery) => brewery.name);

beforeAll(async () => {
  await env.DB.batch(
    [
      `INSERT INTO breweries (id, name, description, prefecture_id, address, status) VALUES
        (1, 'うみ醸造', '海のそばの醸造所', 13, '見本町1-2', 'approved'),
        (2, 'やま醸造', '山の 100%_天然水', 1, NULL, 'approved'),
        (3, 'かわブルーイング', NULL, NULL, NULL, 'approved'),
        (4, '申請中の醸造所', NULL, 27, NULL, 'pending')`,
      "INSERT INTO beer_styles (id, name, status) VALUES (1, 'IPA', 'approved'), (2, '申請中のスタイル', 'pending')",
      `INSERT INTO beers (id, name, brewery_id, style_id, status) VALUES
        (1, 'B ビール', 1, 1, 'approved'),
        (2, 'A ビール', 1, 2, 'approved'),
        (3, '申請中のビール', 1, 1, 'pending'),
        (4, 'やまのビール', 2, NULL, 'approved'),
        (5, '申請中の醸造所のビール', 4, 1, 'approved')`,
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("ブルワリーの一覧", () => {
  it("公開のものだけを、名前の順に返す。都道府県と、公開のビールの数が付く", async () => {
    const { breweries, totalCount } = await list();
    expect(totalCount).toBe(3);
    expect(breweries.map((brewery) => [brewery.name, brewery.prefecture?.name ?? null, brewery.beerCount])).toEqual([
      ["うみ醸造", "東京都", 2],
      ["かわブルーイング", null, 0],
      ["やま醸造", "北海道", 1],
    ]);
  });

  it("都道府県とキーワードで絞り込む", async () => {
    expect(await names("prefecture=13")).toEqual(["うみ醸造"]);
    expect(await names("prefecture=27")).toEqual([]);
    expect(await names("q=醸造")).toEqual(["うみ醸造", "やま醸造"]);
    expect(await names("q=海のそば")).toEqual(["うみ醸造"]);
    expect(await names("q=醸造&prefecture=1")).toEqual(["やま醸造"]);
    expect(await names("q=%25_")).toEqual(["やま醸造"]);
  });

  it("選択肢は、公開のブルワリーがある都道府県だけ", async () => {
    expect(await listBreweryPrefectures(db)).toEqual([
      { id: 1, name: "北海道" },
      { id: 13, name: "東京都" },
    ]);
  });
});

describe("ブルワリーの詳細", () => {
  it("都道府県、公開のビールの数、ビール（名前の順）を返す。公開でないスタイルは付けない", async () => {
    const detail = await getBreweryDetail(db, 1);
    expect(detail?.brewery.name).toBe("うみ醸造");
    expect(detail?.prefecture).toEqual({ id: 13, name: "東京都" });
    expect(detail?.beerCount).toBe(2);
    expect(detail?.beers.map((beer) => [beer.name, beer.style?.name ?? null])).toEqual([
      ["A ビール", null],
      ["B ビール", "IPA"],
    ]);
  });

  it("ビールがなくても返す", async () => {
    const detail = await getBreweryDetail(db, 3);
    expect(detail?.prefecture).toBeNull();
    expect(detail?.beerCount).toBe(0);
    expect(detail?.beers).toEqual([]);
  });

  it("ない・公開でないは null", async () => {
    expect(await getBreweryDetail(db, 999)).toBeNull();
    expect(await getBreweryDetail(db, 4)).toBeNull();
  });
});

describe("集めたデータの項目", () => {
  beforeAll(async () => {
    await env.DB.batch(
      [
        `UPDATE breweries SET operating_status = 'closed', name_kana = 'かわぶるーいんぐ', founded_year = 2015, verified_on = '2026-12-28',
           sources = '[{"url":"https://example.com/about","fetched":"2026-12-28","note":"創業の年"}]'
         WHERE id = 3`,
        "UPDATE beers SET availability = 'seasonal' WHERE id = 1",
      ].map((statement) => env.DB.prepare(statement)),
    );
  });

  it("一覧に、営業の状態が付く", async () => {
    const { breweries } = await list();
    expect(breweries.map((brewery) => [brewery.name, brewery.operatingStatus])).toEqual([
      ["うみ醸造", "open"],
      ["かわブルーイング", "closed"],
      ["やま醸造", "open"],
    ]);
  });

  it("詳細に、読み・創業の年・営業の状態・出典・確かめた日が付く。ビールには、提供の別が付く", async () => {
    expect((await getBreweryDetail(db, 3))?.brewery).toMatchObject({
      nameKana: "かわぶるーいんぐ",
      foundedYear: 2015,
      operatingStatus: "closed",
      verifiedOn: "2026-12-28",
      sources: [{ url: "https://example.com/about", fetched: "2026-12-28", note: "創業の年" }],
    });
    expect((await getBreweryDetail(db, 1))?.beers.map((beer) => [beer.name, beer.availability])).toEqual([
      ["A ビール", null],
      ["B ビール", "seasonal"],
    ]);
  });
});
