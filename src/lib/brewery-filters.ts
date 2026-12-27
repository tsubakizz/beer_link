// ブルワリー一覧（/breweries）の絞り込み。形は旧版と同じ：q（キーワード）、prefecture（都道府県の番号）、page。
// 都道府県だけの絞り込みは、/breweries/prefecture/<番号> のページで出す（検索に載せるページ）。

import { cleanedQuery, keyword, pageNumber, positiveId, withQuery } from "#/lib/query.ts";

export type BreweryFilters = {
  /** キーワード。なければ null */
  q: string | null;
  /** 都道府県の番号。なければ null */
  prefectureId: number | null;
  /** 1 から */
  page: number;
};

export function parseBreweryFilters(params: URLSearchParams): BreweryFilters {
  return {
    q: keyword(params.get("q")),
    prefectureId: positiveId(params.get("prefecture")),
    page: pageNumber(params.get("page")),
  };
}

/** 絞り込みを、URL の ? の後ろにする（page は含めない） */
export function breweryFilterParams(filters: Pick<BreweryFilters, "q" | "prefectureId">): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) {
    params.set("q", filters.q);
  }
  if (filters.prefectureId !== null) {
    params.set("prefecture", String(filters.prefectureId));
  }
  return params;
}

/** 都道府県ごとの一覧のパス */
export function breweryPrefecturePath(prefectureId: number): string {
  return `/breweries/prefecture/${prefectureId}`;
}

/**
 * /breweries に来た URL の、行き先を返す。そのままでよければ null。
 * - 空の欄・読めない値は外す
 * - 都道府県だけの絞り込みは、都道府県ごとの一覧へ
 */
export function breweryListRedirect(params: URLSearchParams): string | null {
  const filters = parseBreweryFilters(params);
  const pageParams = new URLSearchParams();
  if (filters.page > 1) {
    pageParams.set("page", String(filters.page));
  }
  if (filters.prefectureId !== null && !filters.q) {
    return withQuery(breweryPrefecturePath(filters.prefectureId), pageParams.toString());
  }
  const cleaned = breweryFilterParams(filters);
  if (filters.page > 1) {
    cleaned.set("page", String(filters.page));
  }
  const query = cleanedQuery(params, cleaned);
  return query === null ? null : withQuery("/breweries", query);
}

/** ? の後ろに page しか持たないページ（都道府県ごとの一覧など）の、行き先を返す。そのままでよければ null */
export function pageOnlyRedirect(path: string, params: URLSearchParams): string | null {
  const page = pageNumber(params.get("page"));
  const cleaned = new URLSearchParams();
  if (page > 1) {
    cleaned.set("page", String(page));
  }
  const query = cleanedQuery(params, cleaned);
  return query === null ? null : withQuery(path, query);
}
