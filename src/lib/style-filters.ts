// スタイル一覧（/styles）の絞り込み。URL の ? の後ろを読んで、条件と、見出しに使う言葉にする。
// 形は旧版と同じ：q（キーワード）、<味>_min・<味>_max（1〜5）、page。

import { FLAVORS, flavorLevelLabel, type FlavorKey } from "#/lib/flavors.ts";

export type FlavorRange = { min: number | null; max: number | null };

export type StyleFilters = {
  /** キーワード。なければ null */
  q: string | null;
  ranges: Record<FlavorKey, FlavorRange>;
  /** 1 から */
  page: number;
};

/** 1〜5 の整数だけを受ける。それ以外は「指定なし」 */
function level(value: string | null): number | null {
  if (value === null || !/^[1-5]$/.test(value)) {
    return null;
  }
  return Number(value);
}

function pageNumber(value: string | null): number {
  if (value === null || !/^\d{1,6}$/.test(value)) {
    return 1;
  }
  return Math.max(1, Number(value));
}

export function parseStyleFilters(params: URLSearchParams): StyleFilters {
  const q = params.get("q")?.trim() || null;
  const ranges = Object.fromEntries(
    FLAVORS.map(({ key }) => [key, { min: level(params.get(`${key}_min`)), max: level(params.get(`${key}_max`)) }]),
  ) as Record<FlavorKey, FlavorRange>;
  return { q, ranges, page: pageNumber(params.get("page")) };
}

/** 絞り込みを、URL の ? の後ろにする（page は含めない）。指定のないものは書かない */
export function styleFilterParams(filters: Pick<StyleFilters, "q" | "ranges">): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) {
    params.set("q", filters.q);
  }
  for (const { key } of FLAVORS) {
    const { min, max } = filters.ranges[key];
    if (min !== null) {
      params.set(`${key}_min`, String(min));
    }
    if (max !== null) {
      params.set(`${key}_max`, String(max));
    }
  }
  return params;
}

/**
 * フォームから来た URL に、空の値（?q=&bitterness_min=…）や、読めない値が混ざっていたら、整えた ? の後ろを返す。
 * 整える所がなければ null。同じ一覧が、いくつもの URL で出ないようにする
 */
export function cleanedStyleQuery(params: URLSearchParams): string | null {
  const filters = parseStyleFilters(params);
  const cleaned = styleFilterParams(filters);
  if (filters.page > 1) {
    cleaned.set("page", String(filters.page));
  }
  const before = new URLSearchParams(params);
  before.sort();
  const after = new URLSearchParams(cleaned);
  after.sort();
  return before.toString() === after.toString() ? null : cleaned.toString();
}

/** 範囲を言葉にする（「弱め〜普通」「やや強め以上」など）。指定がなければ null */
export function rangeDescription({ min, max }: FlavorRange): string | null {
  const minLabel = flavorLevelLabel(min);
  const maxLabel = flavorLevelLabel(max);
  if (minLabel && maxLabel) {
    return min === max ? minLabel : `${minLabel}〜${maxLabel}`;
  }
  if (minLabel) {
    return `${minLabel}以上`;
  }
  if (maxLabel) {
    return `${maxLabel}以下`;
  }
  return null;
}

/** 絞り込みを、見出しに使う言葉の並びにする（「苦味が強め」「「IPA」を含む」）。絞り込みがなければ空 */
export function filterDescriptions(filters: Pick<StyleFilters, "q" | "ranges">): Array<string> {
  const descriptions: Array<string> = [];
  for (const { key, label } of FLAVORS) {
    const description = rangeDescription(filters.ranges[key]);
    if (description) {
      descriptions.push(`${label}が${description}`);
    }
  }
  if (filters.q) {
    descriptions.push(`「${filters.q}」を含む`);
  }
  return descriptions;
}

/**
 * /styles/bitterness-3 の形（旧版にあった、味の強さからの入り口）なら、絞り込みの ? の後ろを返す。違えば null
 */
export function flavorShortcutQuery(id: string): string | null {
  const match = /^(bitterness|sweetness|body|aroma|sourness)-([1-5])$/.exec(id);
  if (!match) {
    return null;
  }
  return `${match[1]}_min=${match[2]}&${match[1]}_max=${match[2]}`;
}
