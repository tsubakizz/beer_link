// スタイルの解説（data/styles/*.yaml）の取り込み（src/lib/db/style-import.ts）を、D1 に流した結果と、詳細の読み出し。
// テストは、上から順に、同じ D1 に積んでいく。

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb } from "#/lib/db/client.ts";
import { beerStyleOtherNames, beerStyles } from "#/lib/db/schema/index.ts";
import { loadStyleState, planStyleImport, type StyleImportPlan } from "#/lib/db/style-import.ts";
import { getStyleDetail } from "#/lib/db/styles.ts";
import { inlineSql } from "#/lib/sql.ts";
import { parseStyleFile, type StyleEntry } from "#/lib/style-files.ts";

const db = createDb(env.DB);
const TODAY = "2026-12-29";

function entryOf(key: string, yaml: string): StyleEntry {
  const { entry, problems } = parseStyleFile(key, yaml, { today: TODAY });
  if (!entry) {
    throw new Error(problems.join("\n"));
  }
  return entry;
}

// scripts/data.ts と同じ流れ：D1 を読む → 計画を立てる → 値を埋め込んだ SQL にして流す
const readState = () => loadStyleState(async (sql) => (await env.DB.prepare(sql).all()).results);

async function plan(...entries: Array<StyleEntry>): Promise<StyleImportPlan> {
  return planStyleImport(entries, await readState());
}

async function apply({ statements }: StyleImportPlan): Promise<void> {
  if (statements.length > 0) {
    await env.DB.batch(statements.map((statement) => env.DB.prepare(inlineSql(statement))));
  }
}

const styleOf = async (name: string) => (await db.select().from(beerStyles).where(eq(beerStyles.name, name)))[0];

const IPA = `
name: IPA
summary: IPA とは、ホップをたっぷり使った、苦味と香りの強いエール。「100%」や 'quote' も、そのまま入る。
appearance: 金色から銅色。
differences:
  - style: ペールエール
    text: IPA のほうが、苦味と度数が高い。
  - style: 申請中のスタイル
    text: 公開でないスタイルは、ページに出さない。
examples:
  - name: Mihon IPA
    brewery: Mihon Brewing
faqs:
  - q: なぜ苦いのか
    a: ホップを多く使うから。
specs:
  abv_min: 5.5
  abv_max: 7.5
  ibu_min: 40
  ibu_max: 70
  srm_min: 6
  srm_max: 14
verified: 2026-12-29
sources:
  - url: https://example.com/ipa
    fetched: 2026-12-28
`;

beforeAll(async () => {
  await env.DB.batch(
    [
      // IPA は、度数の幅だけが入っている（上はファイルと同じ、下は違う）。IBU と色は空
      `INSERT INTO beer_styles (id, name, abv_min, abv_max, status) VALUES
        (1, 'IPA', 5.0, 7.5, 'approved'),
        (2, 'ペールエール', 4.5, 6.2, 'approved'),
        (3, '申請中のスタイル', NULL, NULL, 'pending')`,
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("スタイルの解説の取り込み", () => {
  it("登録にないスタイルの名前が 1 つでもあれば、何も入れない", async () => {
    const unknown = entryOf("unknown", IPA.replace("name: IPA", "name: どこにもないスタイル"));
    const unknownDifference = entryOf("ipa", IPA.replace("  - style: ペールエール", "  - style: どこにもないスタイル"));
    const result = await plan(unknown, unknownDifference);
    expect(result.errors).toEqual([
      "unknown.yaml：スタイル「どこにもないスタイル」が、登録にない（name は、登録してある名前とぴったり同じに書く）",
      "ipa.yaml：differences のスタイル「どこにもないスタイル」が、登録にない",
    ]);
    expect(result.statements).toEqual([]);
  });

  it("解説を入れる。数値は、空の項目だけを入れて、食い違いは出すだけ", async () => {
    const result = await plan(entryOf("ipa", IPA));
    expect(result.errors).toEqual([]);
    expect(result.changes).toEqual(["IPA：解説を入れる、IBU の下を入れる（40）、IBU の上を入れる（70）、色（SRM）の下を入れる（6）、色（SRM）の上を入れる（14）"]);
    expect(result.conflicts).toEqual(["IPA：度数の下が食い違う（DB は 5、ファイルは 5.5）"]);
    expect(result.counts).toEqual({ registered: 0, updated: 1, unchanged: 0 });
    await apply(result);

    const style = await styleOf("IPA");
    expect(style).toMatchObject({ abvMin: 5, abvMax: 7.5, ibuMin: 40, ibuMax: 70, srmMin: 6, srmMax: 14 });
    expect(style?.guide).toMatchObject({
      summary: "IPA とは、ホップをたっぷり使った、苦味と香りの強いエール。「100%」や 'quote' も、そのまま入る。",
      verifiedOn: "2026-12-29",
      faqs: [{ question: "なぜ苦いのか", answer: "ホップを多く使うから。" }],
    });
  });

  it("もう一度流しても、何も変わらない（食い違いは、出つづける）", async () => {
    const result = await plan(entryOf("ipa", IPA));
    expect(result.statements).toEqual([]);
    expect(result.changes).toEqual([]);
    expect(result.conflicts).toHaveLength(1);
    expect(result.counts).toEqual({ registered: 0, updated: 0, unchanged: 1 });
  });

  it("ファイルを直すと、解説をまるごと入れ替える", async () => {
    const result = await plan(entryOf("ipa", IPA.replace("appearance: 金色から銅色。\n", "aroma: 柑橘の香り。\n")));
    expect(result.changes).toEqual(["IPA：解説を入れ替える"]);
    await apply(result);
    expect((await styleOf("IPA"))?.guide).toMatchObject({ appearance: null, aroma: "柑橘の香り。" });
  });

  it("数値もファイルに合わせる指定（overwriteSpecs）なら、食い違う値を書き換える。ファイルにない数値は残す", async () => {
    const entry = entryOf("ipa", IPA.replace("  srm_min: 6\n  srm_max: 14\n", ""));
    const result = planStyleImport([entry], await readState(), { overwriteSpecs: true });
    expect(result.changes).toEqual(["IPA：解説を入れ替える、度数の下を直す（5 → 5.5）"]);
    expect(result.conflicts).toEqual([]);
    await apply(result);
    expect(await styleOf("IPA")).toMatchObject({ abvMin: 5.5, abvMax: 7.5, ibuMin: 40, ibuMax: 70, srmMin: 6, srmMax: 14 });
    expect(planStyleImport([entry], await readState(), { overwriteSpecs: true }).statements).toEqual([]);
  });
});

const register = (name: string, parent: string, otherName: string) =>
  IPA.replace(
    "name: IPA\n",
    `name: ${name}
register:
  short_description: 短い説明。
  origin: アメリカ
  history: 歴史の文。
  bitterness: 4
  sweetness: 2
  body: 3
  aroma: 4
  sourness: 1
  other_names:
    - name: ${otherName}
  parent: ${parent}
`,
  );

describe("新しいスタイルの登録（register）", () => {
  it("似た名前か、登録にない上位のスタイルがあれば、何も入れない", async () => {
    const similar = await plan(entryOf("a", register("ぺーるえーる", "IPA", "別名A")));
    expect(similar.errors).toEqual(["a.yaml：「ぺーるえーる」と同じか似た名前「ペールエール」が、もうある"]);
    expect(similar.statements).toEqual([]);
    const unknown = await plan(entryOf("a", register("新しいIPA", "どこにもないスタイル", "別名A")));
    expect(unknown.errors).toEqual(["a.yaml：register の parent「どこにもないスタイル」が、登録にない"]);
  });

  it("スタイル・別名・上位との関係を足す。一緒に足すスタイルどうしは、互いに名前を書ける", async () => {
    // 先に読むファイルが、あとのファイルのスタイルを、上位と「違い」の両方に書いている
    const child = entryOf("a", register("孫のIPA", "子のIPA", "別名A").replace("  - style: ペールエール", "  - style: 子のIPA"));
    const parent = entryOf("b", register("子のIPA", "IPA", "別名B"));
    const result = await plan(child, parent);
    expect(result.errors).toEqual([]);
    expect(result.changes).toEqual(["孫のIPA：スタイルを登録して、解説を入れる", "子のIPA：スタイルを登録して、解説を入れる"]);
    expect(result.counts).toEqual({ registered: 2, updated: 0, unchanged: 0 });
    await apply(result);

    const added = await styleOf("孫のIPA");
    expect(added).toMatchObject({ shortDescription: "短い説明。", origin: "アメリカ", history: "歴史の文。", bitterness: 4, abvMin: 5.5, srmMax: 14, status: "approved" });
    expect(added?.createdAt).toBeInstanceOf(Date);
    const middle = await styleOf("子のIPA");
    const detail = await getStyleDetail(db, middle?.id ?? 0);
    expect(detail?.otherNames).toEqual(["別名B"]);
    expect(detail?.parents.map(({ name }) => name)).toEqual(["IPA"]);
    expect(detail?.children.map(({ name }) => name)).toEqual(["孫のIPA"]);

    const again = await plan(child, parent);
    expect(again.statements).toEqual([]);
    expect(again.counts).toEqual({ registered: 0, updated: 0, unchanged: 2 });
  });

  it("別名とも重ならない。登録したあとは、register を書き換えても変わらない", async () => {
    expect((await plan(entryOf("c", register("別名A", "IPA", "別名C")))).errors).toEqual(["c.yaml：「別名A」と同じか似た名前「別名A」が、もうある"]);
    const edited = await plan(entryOf("b", register("子のIPA", "IPA", "別名B").replace("短い説明。", "別の説明。")));
    expect(edited.statements).toEqual([]);
    expect(await db.select({ name: beerStyleOtherNames.name }).from(beerStyleOtherNames)).toHaveLength(2);
  });
});

describe("スタイルの詳細の、解説", () => {
  it("解説と、似たスタイルとの違い（公開のスタイルだけ。数字の幅つき）を返す", async () => {
    const detail = await getStyleDetail(db, 1);
    expect(detail?.guide?.summary).toContain("IPA とは");
    expect(detail?.comparisons).toEqual([
      { id: 2, name: "ペールエール", abvMin: 4.5, abvMax: 6.2, ibuMin: null, ibuMax: null, srmMin: null, srmMax: null, text: "IPA のほうが、苦味と度数が高い。" },
    ]);
  });

  it("解説のないスタイルは、null と、空の並び", async () => {
    const detail = await getStyleDetail(db, 2);
    expect(detail?.guide).toBeNull();
    expect(detail?.comparisons).toEqual([]);
  });
});
