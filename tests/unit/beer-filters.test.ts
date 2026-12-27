// ビール一覧の絞り込み（src/lib/beer-filters.ts）。

import { describe, expect, it } from "vitest";
import {
  ABV_LEVELS,
  beerFilterParams,
  beerListRedirect,
  BITTERNESS_LEVELS,
  legacyBeerListPath,
  levelOf,
  parseBeerFilters,
  structuredBeerPath,
} from "#/lib/beer-filters.ts";
import { formatDate, formatDateTime } from "#/lib/beer-format.ts";

const parse = (query: string) => parseBeerFilters(new URLSearchParams(query));
const redirect = (query: string) => beerListRedirect(new URLSearchParams(query));

describe("絞り込みを読む", () => {
  it("6 つの条件とページを読む", () => {
    expect(parse("q=%20IPA%20&style=3&brewery=2&prefecture=13&bitterness=strong&abv=light&page=2")).toEqual({
      q: "IPA",
      styleId: 3,
      breweryId: 2,
      prefectureId: 13,
      bitterness: "strong",
      abv: "light",
      page: 2,
    });
  });

  it("読めない値は、指定なしにする", () => {
    expect(parse("q=&style=abc&brewery=0&prefecture=-1&bitterness=bitter&abv=9&page=x")).toEqual({
      q: null,
      styleId: null,
      breweryId: null,
      prefectureId: null,
      bitterness: null,
      abv: null,
      page: 1,
    });
  });

  it("URL にするときは、指定のあるものだけを書く", () => {
    expect(beerFilterParams(parse("abv=light&q=IPA&style=3&page=4")).toString()).toBe("q=IPA&style=3&abv=light");
    expect(beerFilterParams(parse("")).toString()).toBe("");
  });
});

describe("専用のページ", () => {
  it("q のない 1 つだけの絞り込みは、専用のページ", () => {
    expect(structuredBeerPath(parse("style=3"))).toBe("/beers/style/3");
    expect(structuredBeerPath(parse("brewery=2"))).toBe("/beers/brewery/2");
    expect(structuredBeerPath(parse("prefecture=13"))).toBe("/beers/prefecture/13");
    expect(structuredBeerPath(parse("bitterness=strong"))).toBe("/beers/bitterness/strong");
    expect(structuredBeerPath(parse("abv=light"))).toBe("/beers/abv/light");
  });

  it("絞り込みなし、2 つ以上、q つきは、専用のページにしない", () => {
    expect(structuredBeerPath(parse(""))).toBeNull();
    expect(structuredBeerPath(parse("style=3&abv=light"))).toBeNull();
    expect(structuredBeerPath(parse("q=IPA&style=3"))).toBeNull();
    expect(structuredBeerPath(parse("q=IPA"))).toBeNull();
  });
});

describe("/beers に来た URL の行き先", () => {
  it("整っていれば、そのまま", () => {
    expect(redirect("")).toBeNull();
    expect(redirect("q=IPA&style=3&page=2")).toBeNull();
    expect(redirect("style=3&abv=light")).toBeNull();
  });

  it("空の欄と、読めない値は外す", () => {
    expect(redirect("q=&style=&brewery=&prefecture=&bitterness=&abv=")).toBe("/beers");
    expect(redirect("q=IPA&style=&abv=light&page=1")).toBe("/beers?q=IPA&abv=light");
  });

  it("1 つだけの絞り込みは、専用のページへ。ページ番号は持っていく", () => {
    expect(redirect("q=&style=3&brewery=&prefecture=&bitterness=&abv=")).toBe("/beers/style/3");
    expect(redirect("bitterness=medium&page=2")).toBe("/beers/bitterness/medium?page=2");
  });
});

describe("旧版の一覧の URL（/beers/style-12）", () => {
  it("いまのパスにする", () => {
    expect(legacyBeerListPath("style-12")).toBe("/beers/style/12");
    expect(legacyBeerListPath("brewery-3")).toBe("/beers/brewery/3");
  });

  it("形が違えば null", () => {
    expect(legacyBeerListPath("12")).toBeNull();
    expect(legacyBeerListPath("style-0")).toBeNull();
    expect(legacyBeerListPath("prefecture-13")).toBeNull();
  });
});

describe("強さの段階", () => {
  it("苦味（IBU）：20 まで弱め、45 まで普通、その上は強め", () => {
    expect([0, 20, 21, 45, 46, 120].map((ibu) => levelOf(BITTERNESS_LEVELS, ibu)?.value)).toEqual([
      "light",
      "light",
      "medium",
      "medium",
      "strong",
      "strong",
    ]);
  });

  it("度数：4.5 まで弱め、7 まで普通、その上は強め。間の値（4.55、7.05）も、どれかに入る", () => {
    expect([0.5, 4.5, 4.55, 4.6, 7, 7.05, 12].map((abv) => levelOf(ABV_LEVELS, abv)?.value)).toEqual([
      "light",
      "light",
      "medium",
      "medium",
      "medium",
      "strong",
      "strong",
    ]);
  });

  it("数字がなければ null", () => {
    expect(levelOf(ABV_LEVELS, null)).toBeNull();
    expect(levelOf(BITTERNESS_LEVELS, undefined)).toBeNull();
  });
});

describe("日付", () => {
  it("日本の時刻で、年月日にする", () => {
    expect(formatDate(new Date("2025-01-02T03:04:05Z"))).toBe("2025年1月2日");
    expect(formatDate(new Date("2025-01-02T15:00:00Z"))).toBe("2025年1月3日");
  });

  it("日本の時刻で、年月日と時刻にする（24 時間）", () => {
    expect(formatDateTime(new Date("2025-01-02T03:04:05Z"))).toBe("2025年1月2日 12:04");
    expect(formatDateTime(new Date("2025-01-02T15:00:00Z"))).toBe("2025年1月3日 00:00");
    expect(formatDateTime(new Date("2025-01-02T23:59:59Z"))).toBe("2025年1月3日 08:59");
  });
});
