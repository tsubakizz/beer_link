// ブルワリー一覧の絞り込み（src/lib/brewery-filters.ts）と、外へのリンク（src/lib/external-url.ts）。

import { describe, expect, it } from "vitest";
import { breweryFilterParams, breweryListRedirect, parseBreweryFilters } from "#/lib/brewery-filters.ts";
import { pageOnlyRedirect } from "#/lib/query.ts";
import { externalUrl, isAffiliateUrl, shopLinks } from "#/lib/external-url.ts";

const redirect = (query: string) => breweryListRedirect(new URLSearchParams(query));

describe("絞り込みを読む", () => {
  it("キーワード、都道府県、ページを読む", () => {
    expect(parseBreweryFilters(new URLSearchParams("q=%20醸造%20&prefecture=13&page=2"))).toEqual({ q: "醸造", prefectureId: 13, page: 2 });
  });

  it("読めない値は、指定なしにする", () => {
    expect(parseBreweryFilters(new URLSearchParams("q=&prefecture=abc&page=0"))).toEqual({ q: null, prefectureId: null, page: 1 });
    expect(parseBreweryFilters(new URLSearchParams("prefecture=0"))).toEqual({ q: null, prefectureId: null, page: 1 });
  });

  it("URL にするときは、指定のあるものだけを書く", () => {
    expect(breweryFilterParams({ q: "醸造", prefectureId: 13 }).toString()).toBe("q=%E9%86%B8%E9%80%A0&prefecture=13");
    expect(breweryFilterParams({ q: null, prefectureId: null }).toString()).toBe("");
  });
});

describe("/breweries に来た URL の行き先", () => {
  it("整っていれば、そのまま", () => {
    expect(redirect("")).toBeNull();
    expect(redirect("q=IPA")).toBeNull();
    expect(redirect("q=IPA&prefecture=13&page=2")).toBeNull();
  });

  it("空の欄と、読めない値は外す", () => {
    expect(redirect("q=&prefecture=")).toBe("/breweries");
    expect(redirect("q=IPA&prefecture=&page=1")).toBe("/breweries?q=IPA");
    expect(redirect("utm=1&page=3")).toBe("/breweries?page=3");
  });

  it("都道府県だけなら、都道府県ごとの一覧へ", () => {
    expect(redirect("prefecture=13")).toBe("/breweries/prefecture/13");
    expect(redirect("q=&prefecture=13")).toBe("/breweries/prefecture/13");
    expect(redirect("prefecture=13&page=2")).toBe("/breweries/prefecture/13?page=2");
  });
});

describe("page しか持たないページの行き先", () => {
  it("page のほかは外す。1 ページ目の page も外す", () => {
    expect(pageOnlyRedirect("/breweries/prefecture/13", new URLSearchParams(""))).toBeNull();
    expect(pageOnlyRedirect("/breweries/prefecture/13", new URLSearchParams("page=2"))).toBeNull();
    expect(pageOnlyRedirect("/breweries/prefecture/13", new URLSearchParams("page=1"))).toBe("/breweries/prefecture/13");
    expect(pageOnlyRedirect("/breweries/prefecture/13", new URLSearchParams("q=a&page=2"))).toBe("/breweries/prefecture/13?page=2");
  });
});

describe("外へのリンク", () => {
  it("http・https だけを通す", () => {
    expect(externalUrl("https://example.com/shop?a=1")).toBe("https://example.com/shop?a=1");
    expect(externalUrl("http://example.com")).toBe("http://example.com/");
    expect(externalUrl("javascript:alert(1)")).toBeNull();
    expect(externalUrl("data:text/html,x")).toBeNull();
    expect(externalUrl("example.com")).toBeNull();
    expect(externalUrl("")).toBeNull();
    expect(externalUrl(null)).toBeNull();
  });

  it("購入先は、URL のあるものだけを、渡した順に並べる", () => {
    expect(
      shopLinks([
        { label: "公式ショップ", kind: "official", url: null },
        { label: "Amazon", kind: "amazon", url: "https://www.amazon.co.jp/x?tag=example-22" },
        { label: "楽天", kind: "rakuten", url: "javascript:void(0)" },
        { label: "その他", kind: "other", url: "https://example.com/" },
      ]),
    ).toEqual([
      { label: "Amazon", href: "https://www.amazon.co.jp/x?tag=example-22", kind: "amazon", affiliate: true },
      { label: "その他", href: "https://example.com/", kind: "other", affiliate: false },
    ]);
  });

  it("アフィリエイトのリンクかは、URL の形で決める（店の種類では決めない）", () => {
    expect(isAffiliateUrl("https://hb.afl.rakuten.co.jp/hgc/x/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fx")).toBe(true);
    expect(isAffiliateUrl("https://a.r10.to/abc")).toBe(true);
    expect(isAffiliateUrl("https://amzn.to/abc")).toBe(true);
    expect(isAffiliateUrl("https://www.amazon.co.jp/dp/B000?tag=example-22")).toBe(true);
    expect(isAffiliateUrl("https://px.a8.net/svt/ejp?a8mat=x")).toBe(true);
    // ふつうの商品ページ・公式サイト
    expect(isAffiliateUrl("https://item.rakuten.co.jp/example/ipa")).toBe(false);
    expect(isAffiliateUrl("https://www.amazon.co.jp/dp/B000")).toBe(false);
    expect(isAffiliateUrl("https://www.amazon.co.jp/dp/B000?tag=")).toBe(false);
    expect(isAffiliateUrl("https://example.com/?tag=example-22")).toBe(false);
    expect(isAffiliateUrl("https://notamazon.co.jp/?tag=example-22")).toBe(false);
    expect(isAffiliateUrl("not a url")).toBe(false);
  });
});
