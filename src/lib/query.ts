// URL の ? の後ろ（絞り込みとページ番号）を読むときに、一覧どうしで共通の小さな関数。

/** page の値。読めなければ 1 */
export function pageNumber(value: string | null): number {
  if (value === null || !/^\d{1,6}$/.test(value)) {
    return 1;
  }
  return Math.max(1, Number(value));
}

/** 表の id（1 以上の整数）。読めなければ null */
export function positiveId(value: string | null | undefined): number | null {
  if (!value || !/^[1-9]\d{0,8}$/.test(value)) {
    return null;
  }
  return Number(value);
}

/** キーワード。前後の空白を取る。空なら null */
export function keyword(value: string | null): string | null {
  return value?.trim() || null;
}

/**
 * 来た ? の後ろ（params）と、読めたものだけで作り直した ? の後ろ（cleaned）を比べる。
 * 同じなら null、違えば cleaned を文字にして返す（ページの側が、その URL へ転送する）。
 * フォームから来た空の欄（?q=&…）や、読めない値で、同じ一覧がいくつもの URL で出ないようにする
 */
export function cleanedQuery(params: URLSearchParams, cleaned: URLSearchParams): string | null {
  const before = new URLSearchParams(params);
  before.sort();
  const after = new URLSearchParams(cleaned);
  after.sort();
  return before.toString() === after.toString() ? null : cleaned.toString();
}

/** パスと ? の後ろをつなぐ。? の後ろが空なら、パスだけ */
export function withQuery(path: string, query: string): string {
  return query ? `${path}?${query}` : path;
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
