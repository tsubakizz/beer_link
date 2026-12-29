// 集めたデータ（data/breweries/*.yaml）の取り込み（src/lib/db/data-import.ts）を、D1 に流した結果。
// テストは、上から順に、同じ D1 に積んでいく。

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { type BreweryEntry, parseBreweryFile } from "#/lib/data-files.ts";
import { createDb } from "#/lib/db/client.ts";
import { type ImportPlan, loadState, planImport } from "#/lib/db/data-import.ts";
import { beers, beerStyles, breweries } from "#/lib/db/schema/index.ts";
import { loadStyleState, planStyleImport } from "#/lib/db/style-import.ts";
import { inlineSql } from "#/lib/sql.ts";
import { parseStyleFile, type StyleEntry } from "#/lib/style-files.ts";

const db = createDb(env.DB);
const TODAY = "2026-12-28";

function entryOf(key: string, yaml: string): BreweryEntry {
  const { entry, problems } = parseBreweryFile(key, yaml, { today: TODAY });
  if (!entry) {
    throw new Error(problems.join("\n"));
  }
  return entry;
}

// scripts/data.ts と同じ流れ：D1 を読む → 計画を立てる → 値を埋め込んだ SQL にして流す
async function plan(...entries: Array<BreweryEntry>): Promise<ImportPlan> {
  return planImport(entries, await loadState(async (sql) => (await env.DB.prepare(sql).all()).results));
}

async function apply({ statements }: ImportPlan): Promise<void> {
  if (statements.length > 0) {
    await env.DB.batch(statements.map((statement) => env.DB.prepare(inlineSql(statement))));
  }
}

async function run(sql: string): Promise<void> {
  await env.DB.prepare(sql).run();
}

const breweryOf = async (name: string) => (await db.select().from(breweries).where(eq(breweries.name, name)))[0];
const beerOf = async (name: string) => (await db.select().from(beers).where(eq(beers.name, name)))[0];

const SOURCES = `
    sources:
      - url: https://example.com/beers
        fetched: 2026-12-27`;

const MIHON = `
name: 見本ブルーイング
name_kana: みほんぶるーいんぐ
prefecture: 山形県
address: 山形県見本市1-2-3
latitude: 38.36
longitude: 140.37
founded_year: 2018
website: https://example.com/
short_description: 見本の町の小さな醸造所。
verified: 2026-12-28
sources:
  - url: https://example.com/about
    fetched: 2026-12-27
    note: 所在地と創業の年
beers:
  - key: weizen
    name: 見本ヴァイツェン
    style: ヴァイツェン
    abv: 5.5
    availability: 定番${SOURCES}
  - key: ipa
    name: 見本 IPA
    style: インディア・ペールエール
    abv: 6.5
    ibu: 45${SOURCES}
  - key: koji
    name: 見本の麹エール
    custom_style: 麹エール${SOURCES}
`;

beforeAll(async () => {
  await run("INSERT INTO beer_styles (id, name, status) VALUES (1, 'ヴァイツェン', 'approved'), (2, 'IPA', 'approved'), (3, '申請中のスタイル', 'pending'), (4, 'その他', 'approved')");
  await run("INSERT INTO beer_style_other_names (style_id, name) VALUES (2, 'インディア・ペールエール'), (3, '申請中の別名')");
});

describe("新しいものを足す", () => {
  it("いま DB にあるものを読む文は、どれも流れる（列の名前が、表と合っている）", async () => {
    const empty = await plan();
    expect(empty).toEqual({
      statements: [],
      errors: [],
      conflicts: [],
      changes: [],
      counts: { newBreweries: 0, newBeers: 0, updatedBreweries: 0, updatedBeers: 0, unchanged: 0 },
    });
  });

  it("ブルワリーとビールが、確認済みで入る。スタイルは名前か別名で、都道府県は名前で、番号になる", async () => {
    const planned = await plan(entryOf("mihon", MIHON));
    expect(planned.errors).toEqual([]);
    expect(planned.conflicts).toEqual([]);
    expect(planned.changes).toEqual([
      "新しいブルワリー：見本ブルーイング（mihon.yaml）",
      "新しいビール：見本ブルーイング / 見本ヴァイツェン",
      "新しいビール：見本ブルーイング / 見本 IPA",
      "新しいビール：見本ブルーイング / 見本の麹エール",
    ]);
    expect(planned.counts).toEqual({ newBreweries: 1, newBeers: 3, updatedBreweries: 0, updatedBeers: 0, unchanged: 0 });
    await apply(planned);

    const brewery = await breweryOf("見本ブルーイング");
    expect(brewery).toMatchObject({
      nameKana: "みほんぶるーいんぐ",
      nameEn: null,
      prefectureId: 6,
      address: "山形県見本市1-2-3",
      latitude: 38.36,
      longitude: 140.37,
      foundedYear: 2018,
      operatingStatus: "open",
      websiteUrl: "https://example.com/",
      shortDescription: "見本の町の小さな醸造所。",
      status: "approved",
      submittedBy: null,
      importKey: "mihon",
      sources: [{ url: "https://example.com/about", fetched: "2026-12-27", note: "所在地と創業の年" }],
      verifiedOn: "2026-12-28",
    });
    expect(await beerOf("見本ヴァイツェン")).toMatchObject({
      breweryId: brewery!.id,
      styleId: 1,
      customStyleText: null,
      abv: 5.5,
      ibu: null,
      availability: "regular",
      status: "approved",
      importKey: "mihon/weizen",
      sources: [{ url: "https://example.com/beers", fetched: "2026-12-27" }],
      verifiedOn: "2026-12-28",
    });
    // 別名で書いたスタイル
    expect(await beerOf("見本 IPA")).toMatchObject({ breweryId: brewery!.id, styleId: 2, abv: 6.5, ibu: 45, availability: null });
    // 登録にないスタイルは、「その他」と、その名前
    expect(await beerOf("見本の麹エール")).toMatchObject({ styleId: 4, customStyleText: "麹エール" });
  });

  it("もう一度流しても、何も変わらない", async () => {
    const again = await plan(entryOf("mihon", MIHON));
    expect(again.statements).toEqual([]);
    expect(again.changes).toEqual([]);
    expect(again.conflicts).toEqual([]);
    expect(again.counts).toEqual({ newBreweries: 0, newBeers: 0, updatedBreweries: 0, updatedBeers: 0, unchanged: 4 });
  });

  it("ファイルに足したビールだけが、あとから入る", async () => {
    const more = `${MIHON}  - key: stout\n    name: 見本スタウト\n    abv: 7${SOURCES}\n`;
    const planned = await plan(entryOf("mihon", more));
    expect(planned.changes).toEqual(["新しいビール：見本ブルーイング / 見本スタウト"]);
    await apply(planned);
    expect(await beerOf("見本スタウト")).toMatchObject({ breweryId: (await breweryOf("見本ブルーイング"))!.id, styleId: null, abv: 7, importKey: "mihon/stout" });
  });
});

describe("すでにある行", () => {
  const TEDE = `
name: 手で入れた醸造
name_kana: てでいれたじょうぞう
prefecture: 東京都
address: 東京都見本区9-9-9
founded_year: 2001
website: https://tede.example.com
verified: 2026-12-28
sources:
  - url: https://tede.example.com/about
    fetched: 2026-12-27
beers:
  - key: lager
    name: 手で入れたラガー
    name_en: Tede Lager
    supplement: |
      原材料：麦芽、ホップ
    abv: 6
    ibu: 30${SOURCES}
`;

  beforeAll(async () => {
    // 管理画面で入れてあった行（取り込み用の名前は、まだ付いていない）
    await run(
      "INSERT INTO breweries (id, name, address, website_url, description) VALUES (100, '手で入れた醸造', 'もとの住所', 'https://tede.example.com/', '')",
    );
    await run("INSERT INTO beers (id, name, brewery_id, abv) VALUES (100, '手で入れたラガー', 100, 5)");
  });

  it("名前がぴったり同じ行につなぎ、空の項目だけを入れる。入っている値は上書きせずに、食い違いとして出す", async () => {
    const planned = await plan(entryOf("tede", TEDE));
    expect(planned.errors).toEqual([]);
    expect(planned.changes).toEqual([
      "手で入れた醸造：ファイル（tede.yaml）とつなぐ。入れる（読み、都道府県、創業の年、出典、確かめた日）",
      "手で入れた醸造 / 手で入れたラガー：ファイルとつなぐ。入れる（英語の名前、IBU、補足情報、出典、確かめた日）",
    ]);
    // Web サイトは、末尾の / の違いだけなので、食い違いに数えない
    expect(planned.conflicts).toEqual([
      "手で入れた醸造 の住所：DB は「もとの住所」、ファイルは「東京都見本区9-9-9」（上書きしていない）",
      "手で入れた醸造 / 手で入れたラガー の度数：DB は「5」、ファイルは「6」（上書きしていない）",
    ]);
    expect(planned.counts).toEqual({ newBreweries: 0, newBeers: 0, updatedBreweries: 1, updatedBeers: 1, unchanged: 0 });
    await apply(planned);

    expect(await breweryOf("手で入れた醸造")).toMatchObject({
      id: 100,
      importKey: "tede",
      nameKana: "てでいれたじょうぞう",
      prefectureId: 13,
      foundedYear: 2001,
      address: "もとの住所",
      websiteUrl: "https://tede.example.com/",
      sources: [{ url: "https://tede.example.com/about", fetched: "2026-12-27" }],
      verifiedOn: "2026-12-28",
    });
    expect(await beerOf("手で入れたラガー")).toMatchObject({ id: 100, importKey: "tede/lager", nameEn: "Tede Lager", abv: 5, ibu: 30, supplement: "原材料：麦芽、ホップ" });
  });

  it("つないだあとは、食い違いだけが残る（流すたびに出る。書き込みはない）", async () => {
    const again = await plan(entryOf("tede", TEDE));
    expect(again.statements).toEqual([]);
    expect(again.conflicts).toHaveLength(2);
    expect(again.counts.unchanged).toBe(2);
  });

  it("名前を変えたファイルは、取り込み用の名前で同じ行に当たる。名前は上書きしない", async () => {
    const renamed = await plan(entryOf("tede", TEDE.replace("name: 手で入れた醸造", "name: 手で入れた醸造所")));
    expect(renamed.statements).toEqual([]);
    expect(renamed.conflicts[0]).toBe("手で入れた醸造所 の名前：DB は「手で入れた醸造」、ファイルは「手で入れた醸造所」（上書きしていない）");
  });

  it("読んでから流すまでの間に、管理画面で入った値は、消さない（SQL の側でも、空のときだけ入れる）", async () => {
    const planned = await plan(entryOf("tede", TEDE.replace("founded_year: 2001", "founded_year: 2001\nname_en: Tede Brewing")));
    expect(planned.changes).toEqual(["手で入れた醸造：入れる（英語の名前）"]);
    await run("UPDATE breweries SET name_en = 'Hand Made Brewing' WHERE id = 100");
    await apply(planned);
    expect((await breweryOf("手で入れた醸造"))?.nameEn).toBe("Hand Made Brewing");
  });

  it("出典は、いまあるものに足す（同じ URL は、ファイルのものにする）。確かめた日は、新しいほうにする", async () => {
    await run("UPDATE breweries SET verified_on = '2026-12-01' WHERE id = 100");
    const updated = TEDE.replace("    fetched: 2026-12-27\nbeers:", "    fetched: 2026-12-28\n    note: 見直した\n  - url: https://tede.example.com/access\n    fetched: 2026-12-28\nbeers:");
    const planned = await plan(entryOf("tede", updated));
    expect(planned.changes).toEqual(["手で入れた醸造：入れる（出典、確かめた日）"]);
    await apply(planned);
    expect(await breweryOf("手で入れた醸造")).toMatchObject({
      sources: [
        { url: "https://tede.example.com/about", fetched: "2026-12-28", note: "見直した" },
        { url: "https://tede.example.com/access", fetched: "2026-12-28" },
      ],
      verifiedOn: "2026-12-28",
    });
    // 古いファイルを流しても、足した出典は消えない。確かめた日も戻らない
    await run("UPDATE breweries SET verified_on = '2026-12-30' WHERE id = 100");
    const older = await plan(entryOf("tede", TEDE));
    await apply(older);
    const brewery = await breweryOf("手で入れた醸造");
    expect(brewery?.sources).toHaveLength(2);
    expect(brewery?.verifiedOn).toBe("2026-12-30");
  });

  it("閉業にするのは通す。閉業を営業中に戻すのは、食い違いとして出す", async () => {
    const closed = await plan(entryOf("tede", TEDE.replace("founded_year: 2001", "founded_year: 2001\nstatus: 閉業")));
    expect(closed.changes).toContain("手で入れた醸造：入れる（営業の状態（閉業））");
    await apply(closed);
    expect((await breweryOf("手で入れた醸造"))?.operatingStatus).toBe("closed");

    const reopened = await plan(entryOf("tede", TEDE));
    expect(reopened.conflicts).toContain("手で入れた醸造 の営業の状態：DB は「閉業」、ファイルは「営業中」（上書きしていない）");
    await apply(reopened);
    expect((await breweryOf("手で入れた醸造"))?.operatingStatus).toBe("closed");
  });

  it("申請中の行につながったら、状態は変えずに、知らせる", async () => {
    await run("INSERT INTO breweries (id, name, status) VALUES (101, '申請中の醸造', 'pending')");
    const planned = await plan(entryOf("shinsei", TEDE.replace("name: 手で入れた醸造", "name: 申請中の醸造").replace(/beers:[\s\S]*/, "")));
    expect(planned.conflicts).toEqual(["申請中の醸造：DB では確認済みになっていない（公開のページに出ない）。出すなら、管理画面で確認済みにする"]);
    await apply(planned);
    expect(await breweryOf("申請中の醸造")).toMatchObject({ status: "pending", importKey: "shinsei", prefectureId: 13 });
  });
});

describe("入れないもの", () => {
  const brewery = (name: string, beersYaml = "") => `
name: ${name}
verified: 2026-12-28
sources:
  - url: https://example.com/about
    fetched: 2026-12-27
${beersYaml}`;

  it("似た名前（かなの種類・大文字と小文字・記号の違いだけ）の行があるときは、入れずに出す。ビールも入れない", async () => {
    await run("INSERT INTO breweries (id, name) VALUES (200, 'Brewlab.108')");
    const planned = await plan(entryOf("brewlab-108", brewery("BREWLAB 108", `beers:\n  - key: ale\n    name: エール${SOURCES}\n`)));
    expect(planned.statements).toEqual([]);
    expect(planned.conflicts).toEqual([
      "BREWLAB 108（brewlab-108.yaml）：似た名前のブルワリーが DB にある（DB は「Brewlab.108」）。同じものなら、ファイルの name を DB と同じに書く。入れていない（ビール 1 件も）",
    ]);
  });

  it("同じ名前の行が、別の取り込み用の名前を持っているときも、入れない", async () => {
    const planned = await plan(entryOf("mihon-2", brewery("見本ブルーイング")));
    expect(planned.statements).toEqual([]);
    expect(planned.conflicts).toEqual([
      "見本ブルーイング（mihon-2.yaml）：同じ名前のブルワリーが、別の取り込み用の名前（mihon）で DB に入っている。入れていない（ビール 0 件も）",
    ]);
  });

  it("同じブルワリーの中の、似た名前のビールも、入れずに出す", async () => {
    // DB の「見本ヴァイツェン」と、かなの種類だけが違う名前を、別の key で書いたファイル
    const yaml = MIHON.replace(/beers:[\s\S]*/, `beers:\n  - key: weizen-2\n    name: 見本ゔぁいつぇん${SOURCES}\n`);
    const planned = await plan(entryOf("mihon", yaml));
    expect(planned.statements).toEqual([]);
    expect(planned.conflicts).toEqual([
      "見本ブルーイング / 見本ゔぁいつぇん：似た名前のビールが DB にある（DB は「見本ヴァイツェン」）。同じものなら、ファイルの name を DB と同じに書く。入れていない",
    ]);
  });

  it("スタイルの名前が登録（確認済みのスタイルと別名）にないときは、何も入れない", async () => {
    const beersYaml = ["どこにもないスタイル", "申請中のスタイル", "申請中の別名"]
      .map((style, index) => `  - key: beer-${index}\n    name: ビール ${index}\n    style: ${style}${SOURCES}\n`)
      .join("");
    const planned = await plan(entryOf("atarashii", brewery("新しい醸造", `beers:\n${beersYaml}`)), entryOf("betsu", brewery("別の新しい醸造")));
    expect(planned.statements).toEqual([]);
    expect(planned.changes).toEqual([]);
    expect(planned.errors).toEqual([
      "atarashii.yaml の「ビール 0」：スタイル「どこにもないスタイル」が、登録（確認済みのスタイルと別名）にない。登録にある名前で書くか、スタイルを足す（data/styles/ の register）",
      "atarashii.yaml の「ビール 1」：スタイル「申請中のスタイル」が、登録（確認済みのスタイルと別名）にない。登録にある名前で書くか、スタイルを足す（data/styles/ の register）",
      "atarashii.yaml の「ビール 2」：スタイル「申請中の別名」が、登録（確認済みのスタイルと別名）にない。登録にある名前で書くか、スタイルを足す（data/styles/ の register）",
    ]);
    expect(await breweryOf("新しい醸造")).toBeUndefined();
    expect(await breweryOf("別の新しい醸造")).toBeUndefined();
  });
});

describe("スタイルを足して、ビールに付ける", () => {
  const NEW_STYLE = `
name: 麹のエール
register:
  short_description: 麹を使ったエール。
  bitterness: 2
  sweetness: 2
  body: 2
  aroma: 3
  sourness: 1
  other_names:
    - name: 麹エール
summary: 麹のエールとは、麹を使ったビールです。
verified: 2026-12-28
sources:
  - url: https://example.com/style
    fetched: 2026-12-27
`;
  const read = async (sql: string) => (await env.DB.prepare(sql).all()).results;

  // scripts/data.ts と同じ：スタイルの文を先に流す
  async function planBoth(yaml: string) {
    const { entry, problems } = parseStyleFile("koji-ale", NEW_STYLE, { today: TODAY });
    expect(problems).toEqual([]);
    const styles: Array<StyleEntry> = entry ? [entry] : [];
    const beerPlan = planImport([entryOf("mihon", yaml)], await loadState(read), styles);
    const stylePlan = planStyleImport(styles, await loadStyleState(read));
    return { ...beerPlan, errors: [...beerPlan.errors, ...stylePlan.errors], statements: [...stylePlan.statements, ...beerPlan.statements] };
  }

  // 「その他」だった麹エールに、足すスタイルの名前を書き、新しいビールは別名で書く
  const DECIDED = `${MIHON.replace("custom_style: 麹エール", "style: 麹のエール")}  - key: koji-2
    name: 二つ目の麹
    style: 麹エール${SOURCES}
`;

  it("一緒に登録するスタイルを、ビールに書ける。「その他」のビールは付け替わり、呼び名は外れる", async () => {
    const planned = await planBoth(DECIDED);
    expect(planned.errors).toEqual([]);
    expect(planned.conflicts).toEqual([]);
    expect(planned.changes).toEqual(["見本ブルーイング / 見本の麹エール：入れる（スタイル）", "新しいビール：見本ブルーイング / 二つ目の麹"]);
    await apply(planned);
    const style = (await db.select().from(beerStyles).where(eq(beerStyles.name, "麹のエール")))[0];
    expect(style?.id).toBeTypeOf("number");
    expect(await beerOf("見本の麹エール")).toMatchObject({ styleId: style!.id, customStyleText: null });
    expect(await beerOf("二つ目の麹")).toMatchObject({ styleId: style!.id });
    expect((await planBoth(DECIDED)).statements).toEqual([]);
  });

  it("「その他」でないスタイルは、上書きしない。読んでから流すまでに決まったスタイルも、消さない", async () => {
    const clash = await planBoth(DECIDED.replace("style: ヴァイツェン", "style: 麹のエール"));
    expect(clash.statements).toEqual([]);
    expect(clash.conflicts).toEqual(["見本ブルーイング / 見本ヴァイツェン のスタイル：DB は「ヴァイツェン」、ファイルは「麹のエール」（上書きしていない）"]);

    await run("UPDATE beers SET style_id = 4, custom_style_text = '呼び名' WHERE name = '見本の麹エール'");
    const late = await planBoth(DECIDED);
    await run("UPDATE beers SET style_id = 1 WHERE name = '見本の麹エール'");
    await apply(late);
    expect(await beerOf("見本の麹エール")).toMatchObject({ styleId: 1, customStyleText: "呼び名" });
  });
});
