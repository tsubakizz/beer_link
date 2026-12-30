// スタイル一覧の絞り込み（src/lib/style-filters.ts）。

import { describe, expect, it } from "vitest";
import {
  cleanedStyleQuery,
  filterDescriptions,
  flavorShortcutQuery,
  parseStyleFilters,
  rangeDescription,
  styleFilterParams,
} from "#/lib/style-filters.ts";

const parse = (query: string) => parseStyleFilters(new URLSearchParams(query));

describe("絞り込みを読む", () => {
  it("何もなければ、条件なしの 1 ページ目", () => {
    const filters = parse("");
    expect(filters.q).toBeNull();
    expect(filters.page).toBe(1);
    expect(filters.ranges.bitterness).toEqual({ min: null, max: null });
  });

  it("キーワードと、味の範囲と、ページを読む", () => {
    const filters = parse("q=%20IPA%20&bitterness_min=3&bitterness_max=5&sourness_max=2&page=2");
    expect(filters.q).toBe("IPA");
    expect(filters.ranges.bitterness).toEqual({ min: 3, max: 5 });
    expect(filters.ranges.sourness).toEqual({ min: null, max: 2 });
    expect(filters.page).toBe(2);
  });

  it("1〜5 でない値と、読めないページは、指定なしにする", () => {
    const filters = parse("bitterness_min=0&bitterness_max=6&body_min=abc&aroma_min=2.5&page=-3");
    expect(filters.ranges.bitterness).toEqual({ min: null, max: null });
    expect(filters.ranges.body.min).toBeNull();
    expect(filters.ranges.aroma.min).toBeNull();
    expect(filters.page).toBe(1);
  });
});

describe("絞り込みを URL にする", () => {
  it("指定のあるものだけを書く", () => {
    expect(styleFilterParams(parse("q=IPA&bitterness_min=3&page=4")).toString()).toBe("q=IPA&bitterness_min=3");
    expect(styleFilterParams(parse("")).toString()).toBe("");
  });
});

describe("URL を整える", () => {
  it("整っていれば null", () => {
    expect(cleanedStyleQuery(new URLSearchParams(""))).toBeNull();
    expect(cleanedStyleQuery(new URLSearchParams("q=IPA&bitterness_min=3&page=2"))).toBeNull();
    expect(cleanedStyleQuery(new URLSearchParams("page=2&q=IPA"))).toBeNull();
  });

  it("フォームから来た空の欄は外す", () => {
    expect(cleanedStyleQuery(new URLSearchParams("q=&bitterness_min=&bitterness_max=3&sweetness_min="))).toBe("bitterness_max=3");
    expect(cleanedStyleQuery(new URLSearchParams("q=&bitterness_min="))).toBe("");
  });

  it("読めない値、知らない名前、1 ページ目の page は外す", () => {
    expect(cleanedStyleQuery(new URLSearchParams("bitterness_min=9&utm=1&page=1"))).toBe("");
    expect(cleanedStyleQuery(new URLSearchParams("q=IPA&page=abc"))).toBe("q=IPA");
  });
});

describe("範囲を言葉にする", () => {
  it("両方・片方・同じ値", () => {
    expect(rangeDescription({ min: 1, max: 3 })).toBe("弱め〜普通");
    expect(rangeDescription({ min: 4, max: 4 })).toBe("やや強め");
    expect(rangeDescription({ min: 4, max: null })).toBe("やや強め以上");
    expect(rangeDescription({ min: null, max: 2 })).toBe("やや弱め以下");
    expect(rangeDescription({ min: null, max: null })).toBeNull();
  });

  it("見出しに使う言葉は、味の順のあとにキーワード", () => {
    expect(filterDescriptions(parse("q=IPA&sourness_min=5&bitterness_min=3&bitterness_max=3"))).toEqual([
      "苦味が普通",
      "酸味が強め以上",
      "「IPA」を含む",
    ]);
    expect(filterDescriptions(parse(""))).toEqual([]);
  });
});

describe("味の強さからの入り口（/styles/bitterness-3）", () => {
  it("絞り込みの URL にする", () => {
    expect(flavorShortcutQuery("bitterness-3")).toBe("bitterness_min=3&bitterness_max=3");
    expect(flavorShortcutQuery("sourness-5")).toBe("sourness_min=5&sourness_max=5");
  });

  it("形が違えば null", () => {
    expect(flavorShortcutQuery("12")).toBeNull();
    expect(flavorShortcutQuery("bitterness-0")).toBeNull();
    expect(flavorShortcutQuery("bitterness-6")).toBeNull();
    expect(flavorShortcutQuery("color-3")).toBeNull();
  });
});
