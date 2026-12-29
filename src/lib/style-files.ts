// スタイルの解説のファイル（data/styles/<名前>.yaml）を読んで、確かめる。通信もしないし、DB も見ない。
// 書き方は docs/data-guide.md の「スタイルの解説」。DB との突き合わせは src/lib/db/style-import.ts。
// Worker には入らない（scripts/data.ts とテストだけが読む）。

import { parse as parseYaml } from "yaml";
import { ABV_SPEC, IBU_SPEC, ORIGIN_MAX, OTHER_NAMES_MAX } from "#/lib/admin-forms.ts";
import { IMPORT_KEY_MAX, IMPORT_KEY_PATTERN, isMap, Reader, readSources } from "#/lib/data-files.ts";
import { SCALE_MAX, SHORT_DESCRIPTION_MAX, STYLE_SCALE_MIN } from "#/lib/db/schema/columns.ts";
import type { FlavorKey } from "#/lib/flavors.ts";
import type { StyleGuide } from "#/lib/style-guide.ts";
import { SUBMIT_NAME_MAX } from "#/lib/submit-form.ts";

/** ひとことで（ページの先頭と、検索結果の抜粋に出る） */
export const STYLE_SUMMARY_MAX = 200;
/** 節の本文（見た目、香り、…）と、質問の答え */
export const STYLE_SECTION_MAX = 600;
/** 似たスタイルとの違い（1 文） */
export const STYLE_DIFFERENCE_MAX = 200;
export const STYLE_QUESTION_MAX = 100;
export const STYLE_FAQ_MAX = 8;
/** 似たスタイルの数（D1 に渡す値の数が決まるように、上を決めておく） */
export const STYLE_DIFFERENCE_COUNT_MAX = 8;
export const STYLE_EXAMPLE_MAX = 12;
/** 色の数字（SRM）の範囲 */
const SRM_SPEC = { min: 1, max: 80, integer: true } as const;
/** 味の 5 段階（0 は「ない」） */
const FLAVOR_SPEC = { min: STYLE_SCALE_MIN, max: SCALE_MAX, integer: true } as const;

/** ファイルに書いた数値（度数・IBU・色の幅）。書いていない項目は null */
export type StyleSpecs = {
  abvMin: number | null;
  abvMax: number | null;
  ibuMin: number | null;
  ibuMax: number | null;
  srmMin: number | null;
  srmMax: number | null;
};

/** 新しく登録するときの値（register）。登録にないスタイルにだけ使う。登録したあとは、管理画面が正 */
export type StyleRegistration = Record<FlavorKey, number | null> & {
  shortDescription: string;
  origin: string | null;
  history: string | null;
  otherNames: Array<string>;
  /** 上位のスタイル（「アメリカンポーター」なら「ポーター」）。登録してあるか、一緒に登録するスタイルの名前 */
  parent: string | null;
};

export type StyleEntry = {
  /** ファイルの名前（拡張子なし） */
  key: string;
  /** 登録してあるスタイルの名前（DB の名前とぴったり同じ） */
  name: string;
  guide: StyleGuide;
  specs: StyleSpecs;
  /** 書いていなければ null（＝登録してあるスタイルの解説） */
  registration: StyleRegistration | null;
};

export type ParsedStyleFile = { entry: StyleEntry | null; problems: Array<string> };

const STYLE_KEYS =
  "name・register・summary・appearance・aroma・taste・mouthfeel・ingredients・differences・examples・pairing・glassware・faqs・classifications・specs・verified・sources";

const EMPTY_SPECS: StyleSpecs = { abvMin: null, abvMax: null, ibuMin: null, ibuMax: null, srmMin: null, srmMax: null };

function readSpecs(reader: Reader, problems: Array<string>): StyleSpecs {
  const map = reader.nested("specs");
  if (map === null) {
    return EMPTY_SPECS;
  }
  const specs = new Reader(map, "specs の ", problems);
  const result: StyleSpecs = {
    abvMin: specs.number("abv_min", ABV_SPEC),
    abvMax: specs.number("abv_max", ABV_SPEC),
    ibuMin: specs.number("ibu_min", IBU_SPEC),
    ibuMax: specs.number("ibu_max", IBU_SPEC),
    srmMin: specs.number("srm_min", SRM_SPEC),
    srmMax: specs.number("srm_max", SRM_SPEC),
  };
  specs.done("abv_min・abv_max・ibu_min・ibu_max・srm_min・srm_max");
  const pairs = [
    ["abv", result.abvMin, result.abvMax],
    ["ibu", result.ibuMin, result.ibuMax],
    ["srm", result.srmMin, result.srmMax],
  ] as const;
  for (const [name, min, max] of pairs) {
    // 書いてあるのに形が違う値は、その不備がもう出ている。「両方書く」は、片方が本当にないときだけ
    const written = (key: string) => (map[key] ?? null) !== null;
    if (written(`${name}_min`) !== written(`${name}_max`)) {
      specs.fail(`${name}_min・${name}_max`, "両方書くか、両方書かない");
    } else if (min !== null && max !== null && min > max) {
      specs.fail(`${name}_min・${name}_max`, "小さいほうを min に書く");
    }
  }
  return result;
}

function readRegistration(reader: Reader, name: string, problems: Array<string>): StyleRegistration | null {
  const map = reader.nested("register");
  if (map === null) {
    return null;
  }
  const register = new Reader(map, "register の ", problems);
  const flavor = (key: FlavorKey): number | null => {
    const before = problems.length;
    const value = register.number(key, FLAVOR_SPEC);
    if (value === null && problems.length === before) {
      register.fail(key, "書いていない（必ず要る）");
    }
    return value;
  };
  const otherNames = register.maps("other_names").map((item, index) => {
    const other = new Reader(item, `register の other_names の ${index + 1} 件目の `, problems);
    const value = other.requiredLine("name", SUBMIT_NAME_MAX);
    other.done("name");
    return value;
  });
  if (new Set([name, ...otherNames]).size !== otherNames.length + 1) {
    register.fail("other_names", "スタイルの名前か、ほかの別名と同じものがある");
  }
  if (otherNames.length > OTHER_NAMES_MAX) {
    register.fail("other_names", `${OTHER_NAMES_MAX} 個まで`);
  }
  const result: StyleRegistration = {
    shortDescription: register.requiredLine("short_description", SHORT_DESCRIPTION_MAX),
    origin: register.line("origin", ORIGIN_MAX),
    history: register.lines("history", STYLE_SECTION_MAX),
    bitterness: flavor("bitterness"),
    sweetness: flavor("sweetness"),
    body: flavor("body"),
    aroma: flavor("aroma"),
    sourness: flavor("sourness"),
    otherNames,
    parent: register.line("parent", SUBMIT_NAME_MAX),
  };
  if (result.parent === name) {
    register.fail("parent", "このスタイル自身は書けない");
  }
  register.done("short_description・origin・history・bitterness・sweetness・body・aroma・sourness・other_names・parent");
  return result;
}

/** 1 つのファイルを読む。key は、ファイルの名前（拡張子なし）。today は、今日の日付（先の日付を断るのに使う） */
export function parseStyleFile(key: string, text: string, { today }: { today: string }): ParsedStyleFile {
  const problems: Array<string> = [];
  if (!IMPORT_KEY_PATTERN.test(key) || key.length > IMPORT_KEY_MAX) {
    problems.push(`ファイルの名前：英小文字・数字・ハイフンだけ、${IMPORT_KEY_MAX} 文字までにする（例：american-ipa.yaml）`);
  }
  let parsed: unknown;
  try {
    parsed = parseYaml(text);
  } catch (error) {
    return { entry: null, problems: [...problems, `YAML として読めない：${error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error)}`] };
  }
  if (!isMap(parsed)) {
    return { entry: null, problems: [...problems, "いちばん上は、「項目: 値」の並びで書く"] };
  }

  const reader = new Reader(parsed, "", problems);
  const name = reader.requiredLine("name", SUBMIT_NAME_MAX);
  const registration = readRegistration(reader, name, problems);
  const summary = reader.requiredLine("summary", STYLE_SUMMARY_MAX);
  const section = (field: string) => reader.lines(field, STYLE_SECTION_MAX);
  const appearance = section("appearance");
  const aroma = section("aroma");
  const taste = section("taste");
  const mouthfeel = section("mouthfeel");
  const ingredients = section("ingredients");
  const pairing = section("pairing");
  const glassware = section("glassware");

  const differences = reader.maps("differences").map((item, index) => {
    const difference = new Reader(item, `differences の ${index + 1} 件目の `, problems);
    const style = difference.requiredLine("style", SUBMIT_NAME_MAX);
    const body = difference.requiredLine("text", STYLE_DIFFERENCE_MAX);
    difference.done("style・text");
    if (style === name) {
      difference.fail("style", "このスタイル自身は書けない");
    }
    return { style, text: body };
  });
  if (new Set(differences.map((difference) => difference.style)).size !== differences.length) {
    reader.fail("differences", "同じスタイルを 2 回書いている");
  }
  if (differences.length > STYLE_DIFFERENCE_COUNT_MAX) {
    reader.fail("differences", `${STYLE_DIFFERENCE_COUNT_MAX} 個まで`);
  }

  const exampleItems = reader.maps("examples");
  if (exampleItems.length > STYLE_EXAMPLE_MAX) {
    reader.fail("examples", `${STYLE_EXAMPLE_MAX} 個まで`);
  }
  const examples = exampleItems.map((item, index) => {
    const example = new Reader(item, `examples の ${index + 1} 件目の `, problems);
    const result = {
      name: example.requiredLine("name", SUBMIT_NAME_MAX),
      brewery: example.line("brewery", SUBMIT_NAME_MAX),
      country: example.line("country", SUBMIT_NAME_MAX),
    };
    example.done("name・brewery・country");
    return result;
  });

  const faqItems = reader.maps("faqs");
  if (faqItems.length > STYLE_FAQ_MAX) {
    reader.fail("faqs", `${STYLE_FAQ_MAX} 個まで`);
  }
  const faqs = faqItems.map((item, index) => {
    const faq = new Reader(item, `faqs の ${index + 1} 件目の `, problems);
    const question = faq.requiredLine("q", STYLE_QUESTION_MAX);
    const before = problems.length;
    const answer = faq.lines("a", STYLE_SECTION_MAX);
    if (answer === null && problems.length === before) {
      faq.fail("a", "書いていない（必ず要る）");
    }
    faq.done("q・a");
    return { question, answer: answer ?? "" };
  });

  const classifications = reader.maps("classifications").map((item, index) => {
    const classification = new Reader(item, `classifications の ${index + 1} 件目の `, problems);
    const result = {
      guide: classification.requiredLine("guide", SUBMIT_NAME_MAX),
      code: classification.line("code", 20),
      name: classification.requiredLine("name", SUBMIT_NAME_MAX),
    };
    classification.done("guide・code・name");
    return result;
  });

  const specs = readSpecs(reader, problems);
  const verifiedOn = reader.requiredDate("verified", today);
  const sources = readSources(reader, "", today, problems);
  reader.done(STYLE_KEYS);

  if (problems.length > 0) {
    return { entry: null, problems };
  }
  return {
    entry: {
      key,
      name,
      specs,
      registration,
      guide: { summary, appearance, aroma, taste, mouthfeel, ingredients, pairing, glassware, differences, examples, faqs, classifications, sources, verifiedOn },
    },
    problems: [],
  };
}

/** ファイルをまたいで確かめる：同じスタイルを、2 つのファイルに書いていないか */
export function checkAcrossStyleFiles(entries: ReadonlyArray<StyleEntry>): Array<string> {
  const byName = new Map<string, Array<string>>();
  for (const entry of entries) {
    byName.set(entry.name, [...(byName.get(entry.name) ?? []), entry.key]);
  }
  return [...byName].filter(([, keys]) => keys.length > 1).map(([name, keys]) => `スタイル「${name}」が、${keys.length} つのファイルにある（${keys.join("・")}）`);
}

/** ファイルに書いてある URL（開くかを確かめる分） */
export function styleUrlsOf(entry: StyleEntry): Array<string> {
  return entry.guide.sources.map((source) => source.url);
}
