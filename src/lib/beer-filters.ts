// ビール一覧（/beers）の絞り込み。形は旧版と同じ：q、style、brewery、prefecture、bitterness、abv、page。
// q のない 1 つだけの絞り込みは、専用のページ（/beers/style/<番号> など。検索に載せるページ）で出す。

import { cleanedQuery, keyword, pageNumber, positiveId, withQuery } from "#/lib/query.ts";

/**
 * 強さの段階。above より大きく、upTo 以下（null は、そちら側に限りがない）。
 * 旧版は「21 以上 45 以下」「4.6 以上 7 以下」と書いていて、4.55% のような値がどの段階にも入らなかった
 */
export type Level = {
  value: "light" | "medium" | "strong";
  label: string;
  /** 範囲の言葉（「IBU 21-45」など） */
  description: string;
  above: number | null;
  upTo: number | null;
};

export type LevelValue = Level["value"];

/** 苦味（IBU）の段階 */
export const BITTERNESS_LEVELS: ReadonlyArray<Level> = [
  { value: "light", label: "弱め", description: "IBU 0-20", above: null, upTo: 20 },
  { value: "medium", label: "普通", description: "IBU 21-45", above: 20, upTo: 45 },
  { value: "strong", label: "強め", description: "IBU 46+", above: 45, upTo: null },
];

/** アルコール度数の段階 */
export const ABV_LEVELS: ReadonlyArray<Level> = [
  { value: "light", label: "弱め", description: "4.5%以下", above: null, upTo: 4.5 },
  { value: "medium", label: "普通", description: "4.6-7%", above: 4.5, upTo: 7 },
  { value: "strong", label: "強め", description: "7%超", above: 7, upTo: null },
];

export function findLevel(levels: ReadonlyArray<Level>, value: string | null | undefined): Level | null {
  return levels.find((level) => level.value === value) ?? null;
}

/** 数字が入る段階。数字がなければ null */
export function levelOf(levels: ReadonlyArray<Level>, amount: number | null | undefined): Level | null {
  if (amount === null || amount === undefined) {
    return null;
  }
  return levels.find((level) => (level.above === null || amount > level.above) && (level.upTo === null || amount <= level.upTo)) ?? null;
}

export type BeerFilters = {
  /** キーワード。なければ null */
  q: string | null;
  styleId: number | null;
  breweryId: number | null;
  prefectureId: number | null;
  bitterness: LevelValue | null;
  abv: LevelValue | null;
  /** 1 から */
  page: number;
};

export type BeerConditions = Omit<BeerFilters, "page">;

export const NO_BEER_CONDITIONS: BeerConditions = {
  q: null,
  styleId: null,
  breweryId: null,
  prefectureId: null,
  bitterness: null,
  abv: null,
};

export function parseBeerFilters(params: URLSearchParams): BeerFilters {
  return {
    q: keyword(params.get("q")),
    styleId: positiveId(params.get("style")),
    breweryId: positiveId(params.get("brewery")),
    prefectureId: positiveId(params.get("prefecture")),
    bitterness: findLevel(BITTERNESS_LEVELS, params.get("bitterness"))?.value ?? null,
    abv: findLevel(ABV_LEVELS, params.get("abv"))?.value ?? null,
    page: pageNumber(params.get("page")),
  };
}

/** 絞り込みを、URL の ? の後ろにする（page は含めない） */
export function beerFilterParams(filters: BeerConditions): URLSearchParams {
  const params = new URLSearchParams();
  const entries: Array<[string, string | number | null]> = [
    ["q", filters.q],
    ["style", filters.styleId],
    ["brewery", filters.breweryId],
    ["prefecture", filters.prefectureId],
    ["bitterness", filters.bitterness],
    ["abv", filters.abv],
  ];
  for (const [name, value] of entries) {
    if (value !== null) {
      params.set(name, String(value));
    }
  }
  return params;
}

export function hasBeerConditions(filters: BeerConditions): boolean {
  return [...beerFilterParams(filters).keys()].length > 0;
}

/** q のない 1 つだけの絞り込みなら、専用のページのパス。そうでなければ null */
export function structuredBeerPath(filters: BeerConditions): string | null {
  if (filters.q) {
    return null;
  }
  const paths = [
    filters.styleId !== null && `/beers/style/${filters.styleId}`,
    filters.breweryId !== null && `/beers/brewery/${filters.breweryId}`,
    filters.prefectureId !== null && `/beers/prefecture/${filters.prefectureId}`,
    filters.bitterness !== null && `/beers/bitterness/${filters.bitterness}`,
    filters.abv !== null && `/beers/abv/${filters.abv}`,
  ].filter((path) => typeof path === "string");
  return paths.length === 1 ? (paths[0] ?? null) : null;
}

/**
 * /beers に来た URL の、行き先を返す。そのままでよければ null。
 * - 空の欄・読めない値は外す
 * - q のない 1 つだけの絞り込みは、専用のページへ
 */
export function beerListRedirect(params: URLSearchParams): string | null {
  const filters = parseBeerFilters(params);
  const pageParams = new URLSearchParams();
  if (filters.page > 1) {
    pageParams.set("page", String(filters.page));
  }
  const structured = structuredBeerPath(filters);
  if (structured) {
    return withQuery(structured, pageParams.toString());
  }
  const cleaned = beerFilterParams(filters);
  if (filters.page > 1) {
    cleaned.set("page", String(filters.page));
  }
  const query = cleanedQuery(params, cleaned);
  return query === null ? null : withQuery("/beers", query);
}

/**
 * 旧版にあった /beers/style-12・/beers/brewery-3 の形なら、いまのパスを返す。違えば null
 */
export function legacyBeerListPath(id: string): string | null {
  const match = /^(style|brewery)-([1-9]\d{0,8})$/.exec(id);
  return match ? `/beers/${match[1]}/${match[2]}` : null;
}
