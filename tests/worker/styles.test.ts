// スタイルの読み出し（src/lib/db/styles.ts）。

import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb } from "#/lib/db/client.ts";
import { getStyleDetail, listStyles } from "#/lib/db/styles.ts";
import { parseStyleFilters } from "#/lib/style-filters.ts";

const db = createDb(env.DB);
const list = (query = "") => listStyles(db, parseStyleFilters(new URLSearchParams(query)));
const names = async (query = "") => (await list(query)).styles.map((style) => style.name);

beforeAll(async () => {
  await env.DB.batch(
    [
      `INSERT INTO beer_styles (id, name, description, bitterness, sweetness, sourness, status) VALUES
        (1, 'IPA', 'ホップの香りと苦味', 5, 2, 1, 'approved'),
        (2, 'ピルスナー', '黄金色のラガー', 3, 2, 1, 'approved'),
        (3, 'ランビック', '自然発酵の酸味', 0, 1, 5, 'approved'),
        (4, 'ヘイジーIPA', '濁りのある IPA。100%_ジューシー', 2, 3, 1, 'approved'),
        (5, 'その他', NULL, NULL, NULL, NULL, 'approved'),
        (6, '申請中のスタイル', NULL, 3, 3, 3, 'pending')`,
      "INSERT INTO beer_style_other_names (style_id, name) VALUES (1, 'インディア・ペールエール'), (2, 'ピルス')",
      // IPA から見て：ヘイジーIPA は子、ピルスナーは兄弟、申請中のスタイルは兄弟（出さない）
      `INSERT INTO beer_style_relations (style_id, related_style_id, relation_type) VALUES
        (1, 4, 3), (1, 2, 1), (1, 6, 1), (4, 1, 2)`,
      "INSERT INTO breweries (id, name, status) VALUES (1, 'A 醸造', 'approved'), (2, '申請中の醸造所', 'pending')",
      `INSERT INTO beers (id, name, brewery_id, style_id, abv, status) VALUES
        (1, '公開の IPA', 1, 1, 6.5, 'approved'),
        (2, '申請中の IPA', 1, 1, 6.0, 'pending'),
        (3, '申請中の醸造所の IPA', 2, 1, 6.0, 'approved'),
        (4, 'ピルス', 1, 2, 5.0, 'approved')`,
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("スタイルの一覧", () => {
  it("公開のものだけを、名前の順に返す。「その他」は出さない", async () => {
    const { styles, totalCount } = await list();
    expect(styles.map((style) => style.name)).toEqual(["IPA", "ピルスナー", "ヘイジーIPA", "ランビック"]);
    expect(totalCount).toBe(4);
  });

  it("味の範囲で絞り込む", async () => {
    expect(await names("bitterness_min=3")).toEqual(["IPA", "ピルスナー"]);
    expect(await names("bitterness_max=2")).toEqual(["ヘイジーIPA", "ランビック"]);
    expect(await names("sourness_min=5&sourness_max=5")).toEqual(["ランビック"]);
    expect(await names("bitterness_min=3&sweetness_min=3")).toEqual([]);
  });

  it("キーワードは、名前・説明・別名から探す。大文字と小文字は区別しない", async () => {
    expect(await names("q=ipa")).toEqual(["IPA", "ヘイジーIPA"]);
    expect(await names("q=ラガー")).toEqual(["ピルスナー"]);
    expect(await names("q=ペールエール")).toEqual(["IPA"]);
  });

  it("キーワードの % と _ は、その文字として探す", async () => {
    expect(await names("q=%25")).toEqual(["ヘイジーIPA"]);
    expect(await names("q=100%25_")).toEqual(["ヘイジーIPA"]);
    expect(await names("q=_")).toEqual(["ヘイジーIPA"]);
  });

  it("ひらがなで書いても、カタカナの名前と別名が見つかる", async () => {
    expect(await names("q=ぴるすなー")).toEqual(["ピルスナー"]);
    expect(await names("q=ぺーるえーる")).toEqual(["IPA"]);
  });

  it("長い言葉で探しても、落ちない", async () => {
    expect(await names(`q=${"あ".repeat(40)}`)).toEqual([]);
    expect(await names(`q=${"ピルスナー".repeat(8)}`)).toEqual([]);
  });

  it("2 ページ目は、31 件目から", async () => {
    const values = Array.from({ length: 30 }, (_, index) => `('追加 ${String(index).padStart(2, "0")}')`).join(", ");
    await env.DB.prepare(`INSERT INTO beer_styles (name) VALUES ${values}`).run();
    const first = await list();
    const second = await list("page=2");
    expect(first.totalCount).toBe(34);
    expect(first.styles).toHaveLength(30);
    expect(second.styles).toHaveLength(4);
    expect(new Set([...first.styles, ...second.styles].map((style) => style.id)).size).toBe(34);
  });
});

describe("スタイルの詳細", () => {
  it("別名、関連するスタイル（種類ごと）、このスタイルのビールを返す", async () => {
    const detail = await getStyleDetail(db, 1);
    expect(detail?.style.name).toBe("IPA");
    expect(detail?.otherNames).toEqual(["インディア・ペールエール"]);
    expect(detail?.parents).toEqual([]);
    expect(detail?.children).toEqual([{ id: 4, name: "ヘイジーIPA" }]);
    expect(detail?.siblings).toEqual([{ id: 2, name: "ピルスナー" }]);
  });

  it("ビールは、公開のもので、公開のブルワリーのものだけ", async () => {
    const detail = await getStyleDetail(db, 1);
    expect(detail?.beers).toEqual([
      {
        id: 1,
        name: "公開の IPA",
        shortDescription: null,
        description: null,
        abv: 6.5,
        ibu: null,
        imageKey: null,
        customStyleText: null,
        availability: null,
        brewery: { id: 1, name: "A 醸造" },
        style: { id: 1, name: "IPA", srmMin: null, srmMax: null },
      },
    ]);
  });

  it("ない・公開でない・「その他」は null", async () => {
    expect(await getStyleDetail(db, 999)).toBeNull();
    expect(await getStyleDetail(db, 6)).toBeNull();
    expect(await getStyleDetail(db, 5)).toBeNull();
  });
});
