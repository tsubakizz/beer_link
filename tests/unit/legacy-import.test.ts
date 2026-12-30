// 旧版のデータを入れる文を作る所（src/lib/db/legacy-import.ts）。D1 に流した結果は tests/worker/legacy-import.test.ts。

import { describe, expect, it } from "vitest";
import { CORRECTED_ADDRESSES, legacyImageKey, legacyImportStatements, MOVED_WEBSITES, STYLE_FILLS } from "#/lib/db/legacy-import.ts";
import { legacyExport } from "#tests/fixtures/legacy-export.ts";

describe("画像の URL をキーにする", () => {
  it("旧版の R2 のドメインは外して、キーだけにする", () => {
    expect(legacyImageKey("https://r2.beer-link.com/beers/abc.webp")).toBe("beers/abc.webp");
  });

  it("URL の中の %20 などは、元の文字に戻す", () => {
    expect(legacyImageKey("https://r2.beer-link.com/beers/7%20photo.webp")).toBe("beers/7 photo.webp");
  });

  it("ほかのドメインの URL は、そのまま持つ", () => {
    expect(legacyImageKey("https://example.com/a.png")).toBe("https://example.com/a.png");
  });

  it("空は null", () => {
    expect(legacyImageKey(null)).toBeNull();
    expect(legacyImageKey("")).toBeNull();
  });
});

describe("旧版のデータを入れる文", () => {
  it("表ごとの件数と、移すときに変えたことを返す", () => {
    const { statements, counts, notes } = legacyImportStatements(legacyExport());
    expect(counts).toMatchObject({ prefectures: 47, users: 1, beer_styles: 2, breweries: 1, beers: 1, reviews: 1, contacts: 0 });
    // 都道府県は入れない（マスターデータ）。お問い合わせは 0 件
    expect(statements).toHaveLength(1 + 2 + 1 + 1 + 1 + 1 + 1 + 1 + 0);
    expect(notes.join("\n")).toContain("ブルワリーのロゴを 1 件、外した: 見本ブルワリー");
    expect(notes.join("\n")).toContain("公開（approved）でないブルワリー・ビール・スタイルが 1 件");
  });

  it("Supabase の画面で保存した形（[{legacy_export: …}]）も、文字列になったセルも受ける", () => {
    const expected = legacyImportStatements(legacyExport()).statements;
    expect(legacyImportStatements([{ legacy_export: legacyExport() }]).statements).toEqual(expected);
    expect(legacyImportStatements({ legacy_export: JSON.stringify(legacyExport()) }).statements).toEqual(expected);
  });

  it("表の名前 → 行の配列、の形でなければ、止める", () => {
    expect(() => legacyImportStatements([1, 2])).toThrow("表の名前 → 行の配列");
  });

  it("都道府県の番号と名前が新しい側と違えば、止める", () => {
    const data = legacyExport();
    data.prefectures[12] = { ...data.prefectures[12]!, name: "東京" };
    expect(() => legacyImportStatements(data)).toThrow("都道府県の番号が、新しい側と合わない");
  });

  it("表が足りなければ、止める", () => {
    const { beers: _beers, ...rest } = legacyExport();
    expect(() => legacyImportStatements(rest)).toThrow("beers がない");
  });

  it("スタイルの申請（beer_style_requests）に行があれば、止める（新しい側に、入れる先の表がない）", () => {
    const data = legacyExport();
    data.beer_style_requests = [{ id: 1, name: "コールドIPA", status: "pending" }];
    expect(() => legacyImportStatements(data)).toThrow("beer_style_requests に 1 件ある");
  });

  it("決めた値でない状態は、止める", () => {
    const data = legacyExport();
    data.beers[0]!.status = "draft";
    expect(() => legacyImportStatements(data)).toThrow("beers の status");
  });

  it("読めない日時は、止める", () => {
    const data = legacyExport();
    data.beers[0]!.created_at = "きのう";
    expect(() => legacyImportStatements(data)).toThrow("beers の created_at");
  });

  it("移転した公式サイトは、いまの URL にして知らせる。ほかの URL は、そのまま入れる", () => {
    const data = legacyExport();
    const [[from, to] = ["", ""]] = MOVED_WEBSITES;
    data.breweries[0]!.website_url = from;
    const moved = legacyImportStatements(data);
    expect(moved.notes.join("\n")).toContain(`見本ブルワリー（${from} → ${to}）`);
    expect(JSON.stringify(moved.statements)).toContain(to);
    expect(JSON.stringify(moved.statements)).not.toContain(from);

    data.breweries[0]!.website_url = "https://example.com/brewery";
    const kept = legacyImportStatements(data);
    expect(kept.notes.join("\n")).not.toContain("移転した公式サイト");
    expect(JSON.stringify(kept.statements)).toContain("https://example.com/brewery");
  });

  it("移転の表は、いまの URL が、さらに移転したことになっていない", () => {
    for (const to of MOVED_WEBSITES.values()) {
      expect(MOVED_WEBSITES.has(to), to).toBe(false);
    }
  });

  it("公式サイトと違うと確かめた住所は、公式のものにして知らせる。ほかの住所は、そのまま入れる", () => {
    const data = legacyExport();
    const [[from, to] = ["", ""]] = CORRECTED_ADDRESSES;
    data.breweries[0]!.address = from;
    const corrected = legacyImportStatements(data);
    expect(corrected.notes.join("\n")).toContain(`見本ブルワリー（${from} → ${to}）`);
    expect(JSON.stringify(corrected.statements)).toContain(to);
    expect(JSON.stringify(corrected.statements)).not.toContain(from);

    data.breweries[0]!.address = "見本市見本町1-2-3";
    const kept = legacyImportStatements(data);
    expect(kept.notes.join("\n")).not.toContain("公式サイトと違っていた住所");
    expect(JSON.stringify(kept.statements)).toContain("見本市見本町1-2-3");
  });

  it("スタイルの味の 0 はそのまま入れ、負の数は 0 にして知らせる", () => {
    const data = legacyExport();
    data.beer_styles[0]!.sweetness = 0;
    data.beer_styles[0]!.bitterness = -1;
    const { statements, notes } = legacyImportStatements(data);
    expect(notes.join("\n")).toContain("IPA の bitterness（-1 → 0）");
    expect(notes.join("\n")).not.toContain("sweetness");
    const style = statements.find(({ sql }) => sql.includes("beer_styles"));
    expect(style?.params).not.toContain(-1);
  });

  it("スタイルの文は、資料と逆だった所だけを替えて知らせる。旧版の側で直してあれば、触らない", () => {
    const data = legacyExport();
    Object.assign(data.beer_styles[1]!, { name: "ケンタッキーコモン", short_description: "歴史的ビール。やや色が濃く酸味があったとされる。" });
    const fixed = legacyImportStatements(data);
    expect(fixed.notes.join("\n")).toContain("スタイルの文と空欄を直した: ケンタッキーコモン");
    expect(JSON.stringify(fixed.statements)).toContain("歴史的ビール。やや色が濃く、穏やかな味わい。");

    Object.assign(data.beer_styles[1]!, { short_description: "直してある文" });
    const kept = legacyImportStatements(data);
    expect(kept.notes.join("\n")).not.toContain("スタイルの文と空欄を直した");
    expect(JSON.stringify(kept.statements)).toContain("直してある文");
  });

  it("空のスタイルの項目は埋める。入っている値（0 も）は、そのまま入れる", () => {
    const data = legacyExport();
    Object.assign(data.beer_styles[1]!, { name: "ウエストコーストIPA", short_description: "旧版の説明", aroma: 0 });
    const style = legacyImportStatements(data).statements.filter(({ sql }) => sql.includes("beer_styles"))[1];
    const fill = STYLE_FILLS["ウエストコーストIPA"]!;
    expect(style?.params).toContain("旧版の説明");
    expect(style?.params).not.toContain(fill.shortDescription);
    // 番号・名前・短い説明・長い説明のあとに、苦味・甘味・ボディ・香り・酸味が並ぶ
    expect(style?.params.slice(3, 9)).toEqual([null, fill.bitterness, fill.sweetness, fill.body, 0, fill.sourness]);
  });

  it("付け先の違う別名は、正しいスタイルに移して知らせる。移してあれば、触らない", () => {
    const data = legacyExport();
    data.beer_styles[1]!.name = "ウエストコーストIPA";
    data.beer_style_other_names = [{ ...data.beer_style_other_names[0]!, style_id: 4, name: "アメリカンIPA" }];
    const aliasOf = (result: ReturnType<typeof legacyImportStatements>) => result.statements.find(({ sql }) => sql.includes("beer_style_other_names"))?.params.slice(0, 3);
    const moved = legacyImportStatements(data);
    expect(moved.notes.join("\n")).toContain("アメリカンIPA（ウエストコーストIPA → IPA）");
    expect(aliasOf(moved)).toEqual([1, 1, "アメリカンIPA"]);

    data.beer_style_other_names[0]!.style_id = 1;
    const kept = legacyImportStatements(data);
    expect(kept.notes.join("\n")).not.toContain("別名の付け先");
    expect(aliasOf(kept)).toEqual([1, 1, "アメリカンIPA"]);
  });

  it("R2 のキーに直せない画像は、URL のまま入れて知らせる", () => {
    const data = legacyExport();
    data.beers[0]!.image_url = "https://example.com/a.png";
    expect(legacyImportStatements(data).notes.join("\n")).toContain("beers id=7: https://example.com/a.png");
  });
});
