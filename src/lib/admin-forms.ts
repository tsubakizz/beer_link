// 管理画面のフォーム（ビール・ブルワリー・スタイル）の入力の確かめ。
// 読んだままの値（Values。文字のまま持ち、不備があったときにフォームへ入れ直す）と、確かめたあとの値（Input）を分ける。
// 欄の名前と範囲は旧版と同じ。足したのは、状態の欄と、ブルワリーの公式ショップ。

import { reviewStatus } from "#/lib/admin.ts";
import type { BeerStyle } from "#/lib/db/schema/beer-styles.ts";
import { CUSTOM_STYLE_TEXT_MAX, type Beer } from "#/lib/db/schema/beers.ts";
import type { Brewery } from "#/lib/db/schema/breweries.ts";
import { type ReviewStatus, SCALE_MAX, SHORT_DESCRIPTION_MAX, STYLE_SCALE_MIN } from "#/lib/db/schema/columns.ts";
import { externalUrl } from "#/lib/external-url.ts";
import { FLAVORS, type FlavorKey, type FlavorValues } from "#/lib/flavors.ts";
import { positiveId } from "#/lib/query.ts";
import { checkName, CONTROL } from "#/lib/submit-form.ts";

/** 説明・歴史の長さ */
export const DESCRIPTION_MAX = 5000;
export const ADDRESS_MAX = 200;
export const ORIGIN_MAX = 100;
export const URL_MAX = 2000;

/** 1 つのスタイルに付けられる別名の数 */
export const OTHER_NAMES_MAX = 20;

type NumberSpec = { min: number; max: number; integer: boolean };

/** ビールの度数と IBU の範囲 */
export const ABV_SPEC = { min: 0, max: 100, integer: false } as const satisfies NumberSpec;
export const IBU_SPEC = { min: 0, max: 200, integer: true } as const satisfies NumberSpec;

/**
 * スタイルのスペック（幅で持つ数）。フォームの欄と、入力の確かめの両方が、ここを見る。
 * key は表の列の頭（abvMin・abvMax）、field はフォームの欄の頭（abv_min・abv_max）
 */
export const STYLE_RANGES = [
  { key: "abv", field: "abv", label: "ABV（%）", help: "アルコール度数の範囲", ...ABV_SPEC },
  { key: "ibu", field: "ibu", label: "IBU", help: "苦味の指標（International Bitterness Units）", ...IBU_SPEC },
  { key: "srm", field: "srm", label: "SRM", help: "色の濃さ（Standard Reference Method）", min: 0, max: 100, integer: true },
  { key: "servingTemp", field: "serving_temp", label: "適温（°C）", help: "推奨の提供温度", min: -10, max: 40, integer: true },
] as const satisfies ReadonlyArray<NumberSpec & { key: string; field: string; label: string; help: string }>;

export type StyleRangeKey = (typeof STYLE_RANGES)[number]["key"];
type RangeFields<Value> = Record<`${StyleRangeKey}Min` | `${StyleRangeKey}Max`, Value>;

export type FormResult<Input> = { ok: true; input: Input } | { ok: false; error: string };

export type BeerFormValues = {
  name: string;
  breweryId: string;
  styleId: string;
  customStyleText: string;
  abv: string;
  ibu: string;
  shortDescription: string;
  description: string;
  officialUrl: string;
  amazonUrl: string;
  rakutenUrl: string;
  otherShopUrl: string;
  status: string;
};

export type BeerFormInput = {
  name: string;
  breweryId: number;
  styleId: number | null;
  customStyleText: string | null;
  abv: number | null;
  ibu: number | null;
  shortDescription: string | null;
  description: string | null;
  officialUrl: string | null;
  amazonUrl: string | null;
  rakutenUrl: string | null;
  otherShopUrl: string | null;
  status: ReviewStatus;
};

export type BreweryFormValues = {
  name: string;
  prefectureId: string;
  address: string;
  websiteUrl: string;
  shortDescription: string;
  description: string;
  officialShopUrl: string;
  amazonUrl: string;
  rakutenUrl: string;
  otherShopUrl: string;
  status: string;
};

export type BreweryFormInput = {
  name: string;
  prefectureId: number | null;
  address: string | null;
  websiteUrl: string | null;
  shortDescription: string | null;
  description: string | null;
  officialShopUrl: string | null;
  amazonUrl: string | null;
  rakutenUrl: string | null;
  otherShopUrl: string | null;
  status: ReviewStatus;
};

export type StyleFormValues = Record<FlavorKey, string> &
  RangeFields<string> & {
    name: string;
    origin: string;
    shortDescription: string;
    description: string;
    history: string;
    /** 別名。1 行に 1 つ */
    otherNames: string;
    status: string;
  };

export type StyleFormInput = FlavorValues &
  RangeFields<number | null> & {
    name: string;
    origin: string | null;
    shortDescription: string | null;
    description: string | null;
    history: string | null;
    otherNames: Array<string>;
    status: ReviewStatus;
  };

// 新しく作るときの、空のフォーム。管理画面から足すものは、はじめから確認済み（旧版と同じ）
export const EMPTY_BEER_FORM: BeerFormValues = {
  name: "",
  breweryId: "",
  styleId: "",
  customStyleText: "",
  abv: "",
  ibu: "",
  shortDescription: "",
  description: "",
  officialUrl: "",
  amazonUrl: "",
  rakutenUrl: "",
  otherShopUrl: "",
  status: "approved",
};

export const EMPTY_BREWERY_FORM: BreweryFormValues = {
  name: "",
  prefectureId: "",
  address: "",
  websiteUrl: "",
  shortDescription: "",
  description: "",
  officialShopUrl: "",
  amazonUrl: "",
  rakutenUrl: "",
  otherShopUrl: "",
  status: "approved",
};

export const EMPTY_STYLE_FORM: StyleFormValues = {
  name: "",
  origin: "",
  shortDescription: "",
  description: "",
  history: "",
  otherNames: "",
  bitterness: "",
  sweetness: "",
  body: "",
  aroma: "",
  sourness: "",
  abvMin: "",
  abvMax: "",
  ibuMin: "",
  ibuMax: "",
  srmMin: "",
  srmMax: "",
  servingTempMin: "",
  servingTempMax: "",
  status: "approved",
};

/** 1 行の欄 */
const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** 複数行の欄。改行を \n にそろえる（ブラウザは \r\n で送る） */
const multiline = (value: unknown): string => (typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "");

/** 状態の欄。「保存して確認済みにする」のボタン（approve）で送られたら、選んである状態にかかわらず、確認済み */
const statusOf = (form: FormData): string => (form.get("approve") ? "approved" : text(form.get("status")));

/** 表の値を、欄に入れる文字にする */
const shown = (value: string | number | null): string => (value === null ? "" : String(value));

/** 欄を順に確かめて、最初に見つけた不備を覚えておく */
class Checker {
  error: string | null = null;

  fail(message: string): null {
    this.error ??= message;
    return null;
  }

  /** 名前（必須） */
  name(value: string, label: string): string {
    const error = checkName(value, label);
    if (error) {
      this.fail(error);
    }
    return value;
  }

  /** 1 行の欄（任意）。空は null */
  line(value: string, label: string, max: number): string | null {
    if (value.length > max) {
      return this.fail(`${label}は${max}文字以内で入力してください`);
    }
    if (CONTROL.test(value)) {
      return this.fail(`${label}に使えない文字が入っています`);
    }
    return value || null;
  }

  /** 複数行の欄（任意）。空は null */
  lines(value: string, label: string, max: number): string | null {
    if (value.length > max) {
      return this.fail(`${label}は${max}文字以内で入力してください`);
    }
    return value || null;
  }

  /** URL の欄（任意）。http(s) だけ。書いたままを持つ（リンクにするときに、もう一度 externalUrl を通す） */
  url(value: string, label: string): string | null {
    if (value === "") {
      return null;
    }
    if (value.length > URL_MAX || externalUrl(value) === null) {
      return this.fail(`${label}は、http:// か https:// で始まる URL を入力してください`);
    }
    return value;
  }

  /** 数の欄（任意）。小数は 2 桁まで */
  number(value: string, label: string, spec: NumberSpec): number | null {
    if (value === "") {
      return null;
    }
    const pattern = spec.integer ? /^-?\d{1,4}$/ : /^-?\d{1,4}(\.\d{1,2})?$/;
    const number = pattern.test(value) ? Number(value) : Number.NaN;
    if (!(number >= spec.min && number <= spec.max)) {
      return this.fail(`${label}は、${spec.min}〜${spec.max} の${spec.integer ? "整数" : "数（小数は 2 桁まで）"}で入力してください`);
    }
    // 「-0」は 0 にする
    return number === 0 ? 0 : number;
  }

  /** 味の強さ（任意）。0（ない）〜5 */
  scale(value: string, label: string): number | null {
    if (value === "") {
      return null;
    }
    const number = /^\d$/.test(value) ? Number(value) : Number.NaN;
    if (!(number >= STYLE_SCALE_MIN && number <= SCALE_MAX)) {
      return this.fail(`${label}は、${STYLE_SCALE_MIN}〜${SCALE_MAX} の間で選んでください`);
    }
    return number;
  }

  /** 選択欄の番号（必須）。読めなければ message */
  requiredId(value: string, message: string): number {
    const id = positiveId(value);
    if (id === null) {
      this.fail(message);
      return 0;
    }
    return id;
  }

  /** 選択欄の番号（任意）。選んであるのに読めなければ message */
  optionalId(value: string, message: string): number | null {
    return value === "" ? null : (positiveId(value) ?? this.fail(message));
  }

  status(value: string): ReviewStatus {
    const status = reviewStatus(value);
    if (status === null) {
      this.fail("状態を選び直してください");
      return "pending";
    }
    return status;
  }

  /** 別名（1 行に 1 つ） */
  otherNames(value: string, styleName: string): Array<string> {
    const names = splitOtherNames(value, styleName);
    if (names.length > OTHER_NAMES_MAX) {
      this.fail(`別名は${OTHER_NAMES_MAX}個までにしてください`);
    }
    for (const name of names) {
      const error = checkName(name, "別名");
      if (error) {
        this.fail(error);
      }
    }
    return names;
  }

  result<Input>(input: Input): FormResult<Input> {
    return this.error === null ? { ok: true, input } : { ok: false, error: this.error };
  }
}

/** 別名の欄を、名前の並びにする。空の行、同じ名前の 2 つ目、スタイル名と同じものは除く */
export function splitOtherNames(value: string, styleName: string): Array<string> {
  const names = value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && line !== styleName);
  return [...new Set(names)];
}

export function readBeerFormValues(form: FormData): BeerFormValues {
  return {
    name: text(form.get("name")),
    breweryId: text(form.get("brewery_id")),
    styleId: text(form.get("style_id")),
    customStyleText: text(form.get("custom_style_text")),
    abv: text(form.get("abv")),
    ibu: text(form.get("ibu")),
    shortDescription: text(form.get("short_description")),
    description: multiline(form.get("description")),
    officialUrl: text(form.get("official_url")),
    amazonUrl: text(form.get("amazon_url")),
    rakutenUrl: text(form.get("rakuten_url")),
    otherShopUrl: text(form.get("other_shop_url")),
    status: statusOf(form),
  };
}

/** いまのビールを、フォームに入れる値にする（編集のとき） */
export function beerFormValues(beer: Beer): BeerFormValues {
  return {
    name: beer.name,
    breweryId: String(beer.breweryId),
    styleId: shown(beer.styleId),
    customStyleText: shown(beer.customStyleText),
    abv: shown(beer.abv),
    ibu: shown(beer.ibu),
    shortDescription: shown(beer.shortDescription),
    description: shown(beer.description),
    officialUrl: shown(beer.officialUrl),
    amazonUrl: shown(beer.amazonUrl),
    rakutenUrl: shown(beer.rakutenUrl),
    otherShopUrl: shown(beer.otherShopUrl),
    status: beer.status,
  };
}

export function parseBeerForm(values: BeerFormValues): FormResult<BeerFormInput> {
  const check = new Checker();
  return check.result({
    name: check.name(values.name, "ビール名"),
    breweryId: check.requiredId(values.breweryId, "ブルワリーを選択してください"),
    styleId: check.optionalId(values.styleId, "スタイルを選び直してください"),
    customStyleText: check.line(values.customStyleText, "スタイル名", CUSTOM_STYLE_TEXT_MAX),
    abv: check.number(values.abv, "ABV", ABV_SPEC),
    ibu: check.number(values.ibu, "IBU", IBU_SPEC),
    shortDescription: check.line(values.shortDescription, "短い説明", SHORT_DESCRIPTION_MAX),
    description: check.lines(values.description, "詳細説明", DESCRIPTION_MAX),
    officialUrl: check.url(values.officialUrl, "公式サイト URL"),
    amazonUrl: check.url(values.amazonUrl, "Amazon URL"),
    rakutenUrl: check.url(values.rakutenUrl, "楽天 URL"),
    otherShopUrl: check.url(values.otherShopUrl, "その他のサイト URL"),
    status: check.status(values.status),
  });
}

export function readBreweryFormValues(form: FormData): BreweryFormValues {
  return {
    name: text(form.get("name")),
    prefectureId: text(form.get("prefecture_id")),
    address: text(form.get("address")),
    websiteUrl: text(form.get("website_url")),
    shortDescription: text(form.get("short_description")),
    description: multiline(form.get("description")),
    officialShopUrl: text(form.get("official_shop_url")),
    amazonUrl: text(form.get("amazon_url")),
    rakutenUrl: text(form.get("rakuten_url")),
    otherShopUrl: text(form.get("other_shop_url")),
    status: statusOf(form),
  };
}

/** いまのブルワリーを、フォームに入れる値にする（編集のとき） */
export function breweryFormValues(brewery: Brewery): BreweryFormValues {
  return {
    name: brewery.name,
    prefectureId: shown(brewery.prefectureId),
    address: shown(brewery.address),
    websiteUrl: shown(brewery.websiteUrl),
    shortDescription: shown(brewery.shortDescription),
    description: shown(brewery.description),
    officialShopUrl: shown(brewery.officialShopUrl),
    amazonUrl: shown(brewery.amazonUrl),
    rakutenUrl: shown(brewery.rakutenUrl),
    otherShopUrl: shown(brewery.otherShopUrl),
    status: brewery.status,
  };
}

export function parseBreweryForm(values: BreweryFormValues): FormResult<BreweryFormInput> {
  const check = new Checker();
  return check.result({
    name: check.name(values.name, "ブルワリー名"),
    prefectureId: check.optionalId(values.prefectureId, "都道府県を選び直してください"),
    address: check.line(values.address, "住所", ADDRESS_MAX),
    websiteUrl: check.url(values.websiteUrl, "公式サイト URL"),
    shortDescription: check.line(values.shortDescription, "短い説明", SHORT_DESCRIPTION_MAX),
    description: check.lines(values.description, "詳細説明", DESCRIPTION_MAX),
    officialShopUrl: check.url(values.officialShopUrl, "公式ショップ URL"),
    amazonUrl: check.url(values.amazonUrl, "Amazon URL"),
    rakutenUrl: check.url(values.rakutenUrl, "楽天 URL"),
    otherShopUrl: check.url(values.otherShopUrl, "その他のサイト URL"),
    status: check.status(values.status),
  });
}

export function readStyleFormValues(form: FormData): StyleFormValues {
  const flavors = Object.fromEntries(FLAVORS.map(({ key }) => [key, text(form.get(key))])) as Record<FlavorKey, string>;
  const ranges = {} as RangeFields<string>;
  for (const { key, field } of STYLE_RANGES) {
    ranges[`${key}Min`] = text(form.get(`${field}_min`));
    ranges[`${key}Max`] = text(form.get(`${field}_max`));
  }
  return {
    ...flavors,
    ...ranges,
    name: text(form.get("name")),
    origin: text(form.get("origin")),
    shortDescription: text(form.get("short_description")),
    description: multiline(form.get("description")),
    history: multiline(form.get("history")),
    otherNames: multiline(form.get("other_names")),
    status: statusOf(form),
  };
}

/** いまのスタイルを、フォームに入れる値にする（編集のとき） */
export function styleFormValues(style: BeerStyle, otherNames: Array<string>): StyleFormValues {
  const flavors = Object.fromEntries(FLAVORS.map(({ key }) => [key, shown(style[key])])) as Record<FlavorKey, string>;
  const ranges = {} as RangeFields<string>;
  for (const { key } of STYLE_RANGES) {
    ranges[`${key}Min`] = shown(style[`${key}Min`]);
    ranges[`${key}Max`] = shown(style[`${key}Max`]);
  }
  return {
    ...flavors,
    ...ranges,
    name: style.name,
    origin: shown(style.origin),
    shortDescription: shown(style.shortDescription),
    description: shown(style.description),
    history: shown(style.history),
    otherNames: otherNames.join("\n"),
    status: style.status,
  };
}

export function parseStyleForm(values: StyleFormValues): FormResult<StyleFormInput> {
  const check = new Checker();
  const name = check.name(values.name, "スタイル名");
  const texts = {
    name,
    origin: check.line(values.origin, "発祥地", ORIGIN_MAX),
    shortDescription: check.line(values.shortDescription, "短い説明", SHORT_DESCRIPTION_MAX),
    description: check.lines(values.description, "説明", DESCRIPTION_MAX),
    history: check.lines(values.history, "歴史・起源", DESCRIPTION_MAX),
    otherNames: check.otherNames(values.otherNames, name),
  };
  const flavors = Object.fromEntries(FLAVORS.map(({ key, label }) => [key, check.scale(values[key], label)])) as FlavorValues;
  const ranges = {} as RangeFields<number | null>;
  for (const range of STYLE_RANGES) {
    const min = check.number(values[`${range.key}Min`], `${range.label}の最小`, range);
    const max = check.number(values[`${range.key}Max`], `${range.label}の最大`, range);
    if (min !== null && max !== null && min > max) {
      check.fail(`${range.label}は、最小が最大を超えないように入力してください`);
    }
    ranges[`${range.key}Min`] = min;
    ranges[`${range.key}Max`] = max;
  }
  return check.result({ ...texts, ...flavors, ...ranges, status: check.status(values.status) });
}
