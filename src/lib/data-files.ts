// 集めたデータのファイル（data/breweries/<取り込み用の名前>.yaml）を読んで、確かめる。通信もしないし、DB も見ない。
// 書き方は docs/data-guide.md。DB との突き合わせ（スタイルの名前、すでにある行）は src/lib/db/data-import.ts。
// Worker には入らない（scripts/data.ts とテストだけが読む。yaml は開発用の依存）。
// 管理画面のフォームと同じにする決まり（読みの形、SNS のホスト、JAN の検査）は src/lib/field-rules.ts。

import { parse as parseYaml } from "yaml";
import { ABV_SPEC, ADDRESS_MAX, DESCRIPTION_MAX, IBU_SPEC, URL_MAX } from "#/lib/admin-forms.ts";
import { OTHER_STYLE_NAME } from "#/lib/db/beers.ts";
import { PREFECTURE_NAMES } from "#/lib/db/master.ts";
import { CUSTOM_STYLE_TEXT_MAX } from "#/lib/db/schema/beers.ts";
import {
  type Availability,
  type DataSource,
  FOUNDED_YEAR_MAX,
  FOUNDED_YEAR_MIN,
  type OperatingStatus,
  SHORT_DESCRIPTION_MAX,
} from "#/lib/db/schema/columns.ts";
import { externalUrl } from "#/lib/external-url.ts";
import { hasHost, isInJapan, isJanCode, KANA_PATTERN, parseSupplement, SNS_HOSTS, SUPPLEMENT_MAX } from "#/lib/field-rules.ts";
import { AVAILABILITY_LABELS, OPERATING_STATUS_LABELS } from "#/lib/labels.ts";
import { similarityKey } from "#/lib/name-order.ts";
import { CONTROL, SUBMIT_NAME_MAX } from "#/lib/submit-form.ts";

/** 取り込み用の名前（ファイルの名前と、ビールの key）。URL にもファイルの名前にも、そのまま使える字だけ */
export const IMPORT_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const IMPORT_KEY_MAX = 60;

/** 出典の覚え書き（何を確かめたページか）の長さ */
export const SOURCE_NOTE_MAX = 200;

export type BeerEntry = {
  /** ブルワリーの中で、このビールを指す名前。DB の import_key は「<ブルワリーの名前>/<これ>」 */
  key: string;
  name: string;
  nameKana: string | null;
  nameEn: string | null;
  /** スタイルの名前（登録してあるスタイルか、その別名）。番号には、取り込むときに直す */
  style: string | null;
  /** 登録にないスタイルの名前。あるときは、style は「その他」（アプリの決まりと同じ） */
  customStyleText: string | null;
  abv: number | null;
  ibu: number | null;
  availability: Availability | null;
  janCode: string | null;
  officialUrl: string | null;
  shortDescription: string | null;
  description: string | null;
  /** 補足情報（1 行に 1 つ、「見出し：中身」） */
  supplement: string | null;
  verifiedOn: string;
  sources: Array<DataSource>;
};

export type BreweryEntry = {
  /** ファイルの名前（拡張子なし）。DB の import_key */
  key: string;
  name: string;
  nameKana: string | null;
  nameEn: string | null;
  prefecture: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  foundedYear: number | null;
  operatingStatus: OperatingStatus;
  websiteUrl: string | null;
  xUrl: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  officialShopUrl: string | null;
  shortDescription: string | null;
  description: string | null;
  verifiedOn: string;
  sources: Array<DataSource>;
  beers: Array<BeerEntry>;
};

/** 1 つのファイルを読んだ結果。不備があれば、entry は null */
export type ParsedFile = { entry: BreweryEntry | null; problems: Array<string> };

export type YamlMap = Record<string, unknown>;

export function isMap(value: unknown): value is YamlMap {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** YYYY-MM-DD で、実際にある日か（2026-02-30 のような日を除く） */
export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** 今日の日付（日本の時間で。YYYY-MM-DD）。コンテナの時計は UTC なので、そのまま切ると、朝の 9 時まで前の日になる */
export function todayInJapan(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function labelsToValues<Value extends string>(labels: Record<Value, string>): Map<string, Value> {
  return new Map((Object.entries(labels) as Array<[Value, string]>).map(([value, label]) => [label, value]));
}

const AVAILABILITY_BY_LABEL = labelsToValues(AVAILABILITY_LABELS);
const OPERATING_STATUS_BY_LABEL = labelsToValues(OPERATING_STATUS_LABELS);

/** 項目を 1 つずつ読んで、確かめる。不備は problems に足していく（最初の 1 つで止めずに、全部を出す） */
export class Reader {
  private readonly seen = new Set<string>();
  private readonly map: YamlMap;
  /** 不備を書くときの、場所の頭（ブルワリーは ""、ビールは「beers の 2 件目「…」の 」） */
  private readonly where: string;
  private readonly problems: Array<string>;

  constructor(map: YamlMap, where: string, problems: Array<string>) {
    this.map = map;
    this.where = where;
    this.problems = problems;
  }

  fail(key: string, message: string): null {
    this.problems.push(`${this.where}${key}：${message}`);
    return null;
  }

  /** 書いてあれば、その値。書いていない（か、値が空）なら null */
  private take(key: string): unknown {
    this.seen.add(key);
    return this.map[key] ?? null;
  }

  private string(key: string): string | null {
    const value = this.take(key);
    if (value === null) {
      return null;
    }
    if (typeof value !== "string") {
      return this.fail(key, "文字で書く（数や true/false に見える値は、引用符で囲む）");
    }
    return value.replace(/\r\n?/g, "\n").trim() || null;
  }

  /** 1 行の文字 */
  line(key: string, max: number): string | null {
    const value = this.string(key);
    if (value === null) {
      return null;
    }
    if (CONTROL.test(value)) {
      return this.fail(key, "1 行で書く（改行やタブは入れられない）");
    }
    if (value.length > max) {
      return this.fail(key, `${max} 文字まで（いまは ${value.length} 文字）`);
    }
    return value;
  }

  /** 複数行の文字 */
  lines(key: string, max: number): string | null {
    const value = this.string(key);
    if (value !== null && value.length > max) {
      return this.fail(key, `${max} 文字まで（いまは ${value.length} 文字）`);
    }
    return value;
  }

  /** 必ず書く項目が、読めなかったとき（ほかの不備が出ていなければ、「書いていない」を足す） */
  private required<Value>(key: string, read: () => Value | null, fallback: Value): Value {
    const before = this.problems.length;
    const value = read();
    if (value === null && this.problems.length === before) {
      this.fail(key, "書いていない（必ず要る）");
    }
    return value ?? fallback;
  }

  requiredLine(key: string, max: number): string {
    return this.required(key, () => this.line(key, max), "");
  }

  requiredDate(key: string, today: string): string {
    return this.required(key, () => this.date(key, today), "");
  }

  requiredUrl(key: string): string {
    return this.required(key, () => this.url(key), "");
  }

  /** 取り込み用の名前 */
  importKey(key: string): string {
    return this.required(
      key,
      () => {
        const value = this.line(key, IMPORT_KEY_MAX);
        if (value !== null && !IMPORT_KEY_PATTERN.test(value)) {
          return this.fail(key, "英小文字・数字・ハイフンだけで書く（例：koji-weizen）");
        }
        return value;
      },
      "",
    );
  }

  /** 読み */
  kana(key: string): string | null {
    const value = this.line(key, SUBMIT_NAME_MAX);
    if (value !== null && !KANA_PATTERN.test(value)) {
      return this.fail(key, "ひらがなと「ー」だけで書く（カタカナ、空白、数字、記号は使わない。例：ぶりゅーらぼとうはち）");
    }
    return value;
  }

  /** URL。hosts を渡すと、そのサイトのものだけ */
  url(key: string, hosts?: ReadonlyArray<string>): string | null {
    const value = this.line(key, URL_MAX);
    if (value === null) {
      return null;
    }
    if (externalUrl(value) === null || /\s/.test(value)) {
      return this.fail(key, "http:// か https:// で始まる URL を書く");
    }
    if (hosts && !hasHost(value, hosts)) {
      return this.fail(key, `${hosts.join(" か ")} の URL を書く`);
    }
    return value;
  }

  number(key: string, { min, max, integer }: { min: number; max: number; integer: boolean }): number | null {
    const value = this.take(key);
    if (value === null) {
      return null;
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return this.fail(key, "数で書く（引用符で囲まない）");
    }
    if (integer ? !Number.isInteger(value) : Math.round(value * 100) / 100 !== value) {
      return this.fail(key, integer ? "整数で書く" : "小数は 2 桁まで");
    }
    if (value < min || value > max) {
      return this.fail(key, `${min}〜${max} の間で書く`);
    }
    return value;
  }

  /** 緯度・経度（小数の桁は問わない） */
  coordinate(key: string, limit: number): number | null {
    const value = this.take(key);
    if (value === null) {
      return null;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > limit) {
      return this.fail(key, `-${limit}〜${limit} の数で書く`);
    }
    return value;
  }

  date(key: string, today: string): string | null {
    const value = this.take(key);
    if (value === null) {
      return null;
    }
    if (typeof value !== "string" || !isDate(value)) {
      return this.fail(key, "日付を YYYY-MM-DD で書く（例：2026-12-28）");
    }
    if (value > today) {
      return this.fail(key, `先の日付は書けない（今日は ${today}）`);
    }
    return value;
  }

  /** 決まった呼び名のどれか。表に入れる値にして返す */
  choice<Value extends string>(key: string, byLabel: Map<string, Value>): Value | null {
    const value = this.take(key);
    if (value === null) {
      return null;
    }
    const found = typeof value === "string" ? byLabel.get(value.trim()) : undefined;
    return found ?? this.fail(key, `${[...byLabel.keys()].join("・")} のどれかを書く`);
  }

  /** 項目の並びの、並び（sources・beers）。書いていなければ、空 */
  maps(key: string): Array<YamlMap> {
    const value = this.take(key);
    if (value === null) {
      return [];
    }
    if (!Array.isArray(value) || !value.every(isMap)) {
      this.fail(key, "「- 項目: 値」の並びで書く");
      return [];
    }
    return value;
  }

  /** 項目の入れ子（specs）。書いていなければ null */
  nested(key: string): YamlMap | null {
    const value = this.take(key);
    if (value === null) {
      return null;
    }
    return isMap(value) ? value : this.fail(key, "「項目: 値」の並びで書く");
  }

  /** 読まなかった項目があれば、書き間違いとして出す */
  done(known: string): void {
    for (const key of Object.keys(this.map)) {
      if (!this.seen.has(key)) {
        this.problems.push(`${this.where}${key}：知らない項目（書けるのは ${known}）`);
      }
    }
  }
}

export function readSources(reader: Reader, where: string, today: string, problems: Array<string>): Array<DataSource> {
  const sources: Array<DataSource> = [];
  const items = reader.maps("sources");
  items.forEach((item, index) => {
    const source = new Reader(item, `${where}sources の ${index + 1} 件目の `, problems);
    const url = source.requiredUrl("url");
    const fetched = source.requiredDate("fetched", today);
    const note = source.line("note", SOURCE_NOTE_MAX);
    source.done("url・fetched・note");
    if (sources.some((other) => other.url === url)) {
      source.fail("url", "同じ URL を 2 回書いている");
    }
    sources.push({ url, fetched, ...(note === null ? {} : { note }) });
  });
  if (items.length === 0 && !problems.some((problem) => problem.startsWith(`${where}sources：`))) {
    reader.fail("sources", "書いていない（どのページで確かめたかを、1 つ以上書く）");
  }
  return sources;
}

/** スタイルの決まっていないビール（style を書いていないか、「その他」のもの）。customStyleText は、公式の呼び名（なければ null） */
export function undecidedStyles(entries: ReadonlyArray<BreweryEntry>): Array<{ owner: string; customStyleText: string | null }> {
  return entries.flatMap((entry) =>
    entry.beers
      .filter((beer) => beer.style === null || beer.style === OTHER_STYLE_NAME)
      .map((beer) => ({ owner: `${entry.name} / ${beer.name}（${entry.key}.yaml）`, customStyleText: beer.customStyleText })),
  );
}

const BEER_KEYS = "key・name・name_kana・name_en・style・custom_style・abv・ibu・availability・jan・official_url・short_description・description・supplement・verified・sources";

function readBeer(item: YamlMap, index: number, breweryVerifiedOn: string, today: string, problems: Array<string>): BeerEntry {
  const label = typeof item.name === "string" ? `「${item.name.trim()}」` : "";
  const where = `beers の ${index + 1} 件目${label}の `;
  const reader = new Reader(item, where, problems);
  const janCode = reader.line("jan", 13);
  if (janCode !== null && !isJanCode(janCode)) {
    reader.fail("jan", "8 桁か 13 桁の JAN コードを書く（最後の桁の検査が合わない。写し間違いがないかを見る）");
  }
  // 登録にないスタイルは、「その他」にして、名前を custom_style に書く（ページは、「その他」のときだけ custom_style を出す）
  const customStyleText = reader.line("custom_style", CUSTOM_STYLE_TEXT_MAX);
  const writtenStyle = reader.line("style", SUBMIT_NAME_MAX);
  if (customStyleText !== null && writtenStyle !== null && writtenStyle !== OTHER_STYLE_NAME) {
    reader.fail("custom_style", `登録にないスタイルのときだけ書く（style は書かないか、「${OTHER_STYLE_NAME}」にする）`);
  }
  const supplement = reader.lines("supplement", SUPPLEMENT_MAX);
  for (const problem of parseSupplement(supplement).problems) {
    reader.fail("supplement", problem);
  }
  const beer: BeerEntry = {
    key: reader.importKey("key"),
    name: reader.requiredLine("name", SUBMIT_NAME_MAX),
    nameKana: reader.kana("name_kana"),
    nameEn: reader.line("name_en", SUBMIT_NAME_MAX),
    style: customStyleText === null ? writtenStyle : OTHER_STYLE_NAME,
    customStyleText,
    abv: reader.number("abv", ABV_SPEC),
    ibu: reader.number("ibu", IBU_SPEC),
    availability: reader.choice("availability", AVAILABILITY_BY_LABEL),
    janCode,
    officialUrl: reader.url("official_url"),
    shortDescription: reader.line("short_description", SHORT_DESCRIPTION_MAX),
    description: reader.lines("description", DESCRIPTION_MAX),
    supplement,
    // 書いていなければ、ブルワリーの確かめた日と同じ
    verifiedOn: reader.date("verified", today) ?? breweryVerifiedOn,
    sources: readSources(reader, where, today, problems),
  };
  reader.done(BEER_KEYS);
  return beer;
}

const BREWERY_KEYS =
  "name・name_kana・name_en・prefecture・address・latitude・longitude・founded_year・status・website・x・instagram・facebook・official_shop・short_description・description・verified・sources・beers";

/** 名前どうしが、同じか、似ている（かなの種類・大文字と小文字・記号の違いだけ）ものの組を、不備として出す */
function nameClashes(names: ReadonlyArray<string>, what: string): Array<string> {
  const problems: Array<string> = [];
  const seen = new Map<string, string>();
  for (const name of names) {
    const key = similarityKey(name);
    const other = seen.get(key);
    if (other === undefined) {
      seen.set(key, name);
    } else if (other === name) {
      problems.push(`同じ名前の${what}が 2 つある（${name}）`);
    } else {
      problems.push(`似た名前の${what}がある（${other} と ${name}）。同じものなら 1 つにまとめる`);
    }
  }
  return problems;
}

/**
 * 1 つのファイルを読む。key はファイルの名前（拡張子なし）、today は今日の日付（先の日付を断るため）。
 * 不備は、見つけたものを全部返す
 */
export function parseBreweryFile(key: string, text: string, { today }: { today: string }): ParsedFile {
  const problems: Array<string> = [];
  if (!IMPORT_KEY_PATTERN.test(key) || key.length > IMPORT_KEY_MAX) {
    problems.push(`ファイルの名前：英小文字・数字・ハイフンだけで、${IMPORT_KEY_MAX} 文字までにする（例：brewlab-108.yaml）`);
  }
  let data: unknown;
  try {
    data = parseYaml(text);
  } catch (error) {
    const reason = error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error);
    return { entry: null, problems: [...problems, `YAML として読めない：${reason}`] };
  }
  if (!isMap(data)) {
    return { entry: null, problems: [...problems, "「項目: 値」の並びで書く"] };
  }

  const reader = new Reader(data, "", problems);
  const verifiedOn = reader.requiredDate("verified", today);
  const prefecture = reader.line("prefecture", 10);
  if (prefecture !== null && !(PREFECTURE_NAMES as ReadonlyArray<string>).includes(prefecture)) {
    reader.fail("prefecture", "都道府県の名前を、「県」「府」「都」まで書く（例：山形県）");
  }
  const latitude = reader.coordinate("latitude", 90);
  const longitude = reader.coordinate("longitude", 180);
  if ((latitude === null) !== (longitude === null)) {
    reader.fail(latitude === null ? "latitude" : "longitude", "緯度と経度は、両方書くか、両方書かない");
  } else if (latitude !== null && longitude !== null && prefecture !== null) {
    if (!isInJapan(latitude, longitude)) {
      reader.fail("latitude", "日本の範囲の外になっている（緯度と経度を、逆に書いていないか）");
    }
  }
  const foundedYear = reader.number("founded_year", { min: FOUNDED_YEAR_MIN, max: FOUNDED_YEAR_MAX, integer: true });
  if (foundedYear !== null && verifiedOn !== "" && foundedYear > Number(verifiedOn.slice(0, 4))) {
    reader.fail("founded_year", "確かめた日（verified）より先の年になっている");
  }

  const entry: BreweryEntry = {
    key,
    name: reader.requiredLine("name", SUBMIT_NAME_MAX),
    nameKana: reader.kana("name_kana"),
    nameEn: reader.line("name_en", SUBMIT_NAME_MAX),
    prefecture,
    address: reader.line("address", ADDRESS_MAX),
    latitude,
    longitude,
    foundedYear,
    // 書いていなければ、営業中
    operatingStatus: reader.choice("status", OPERATING_STATUS_BY_LABEL) ?? "open",
    websiteUrl: reader.url("website"),
    xUrl: reader.url("x", SNS_HOSTS.x),
    instagramUrl: reader.url("instagram", SNS_HOSTS.instagram),
    facebookUrl: reader.url("facebook", SNS_HOSTS.facebook),
    officialShopUrl: reader.url("official_shop"),
    shortDescription: reader.line("short_description", SHORT_DESCRIPTION_MAX),
    description: reader.lines("description", DESCRIPTION_MAX),
    verifiedOn,
    sources: readSources(reader, "", today, problems),
    beers: reader.maps("beers").map((item, index) => readBeer(item, index, verifiedOn, today, problems)),
  };
  reader.done(BREWERY_KEYS);

  const keys = entry.beers.map((beer) => beer.key).filter((beerKey) => beerKey !== "");
  for (const duplicate of new Set(keys.filter((beerKey, index) => keys.indexOf(beerKey) !== index))) {
    problems.push(`beers：同じ key が 2 つある（${duplicate}）`);
  }
  problems.push(
    ...nameClashes(
      entry.beers.map((beer) => beer.name).filter((name) => name !== ""),
      "ビール",
    ).map((problem) => `beers：${problem}`),
  );

  return problems.length === 0 ? { entry, problems } : { entry: null, problems };
}

/** ファイルをまたいで確かめる（同じブルワリーを、2 つのファイルに書いていないか） */
export function checkAcrossFiles(entries: ReadonlyArray<BreweryEntry>): Array<string> {
  return nameClashes(
    entries.map((entry) => entry.name),
    "ブルワリー",
  );
}

/** ファイルに書いてある URL の全部（重なりは除く）。開くかどうかを確かめるのに使う */
export function urlsOf(entry: BreweryEntry): Array<string> {
  const urls = [
    entry.websiteUrl,
    entry.xUrl,
    entry.instagramUrl,
    entry.facebookUrl,
    entry.officialShopUrl,
    ...entry.sources.map((source) => source.url),
    ...entry.beers.flatMap((beer) => [beer.officialUrl, ...beer.sources.map((source) => source.url)]),
  ];
  return [...new Set(urls.filter((url): url is string => url !== null))];
}
