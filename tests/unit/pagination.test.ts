// 一覧のページ送り（src/lib/pagination.ts）。

import { describe, expect, it } from "vitest";
import { lastPage, pageUrl, paginate } from "#/lib/pagination.ts";

describe("ページ送り", () => {
  it("83 件は 3 ページ。1 ページ目は 1-30 件", () => {
    expect(paginate(1, 83)).toEqual({ currentPage: 1, totalPages: 3, pages: [1, 2, 3], startItem: 1, endItem: 30 });
  });

  it("最後のページは、残りの件数まで", () => {
    expect(paginate(3, 83)).toMatchObject({ startItem: 61, endItem: 83 });
  });

  it("ページが多いときは、いまのページを真ん中に 5 つ並べる", () => {
    expect(paginate(6, 300).pages).toEqual([4, 5, 6, 7, 8]);
    expect(paginate(1, 300).pages).toEqual([1, 2, 3, 4, 5]);
    expect(paginate(10, 300).pages).toEqual([6, 7, 8, 9, 10]);
  });

  it("0 件でも 1 ページ", () => {
    expect(paginate(1, 0).totalPages).toBe(1);
  });

  it("最後のページの番号", () => {
    expect(lastPage(0)).toBe(1);
    expect(lastPage(30)).toBe(1);
    expect(lastPage(31)).toBe(2);
    expect(lastPage(83)).toBe(3);
  });
});

describe("ページの URL", () => {
  it("1 ページ目には page を付けない", () => {
    expect(pageUrl("/styles", new URLSearchParams(""), 1)).toBe("/styles");
    expect(pageUrl("/styles", new URLSearchParams("q=IPA"), 1)).toBe("/styles?q=IPA");
  });

  it("2 ページ目からは、条件のあとに page を付ける", () => {
    expect(pageUrl("/styles", new URLSearchParams(""), 2)).toBe("/styles?page=2");
    expect(pageUrl("/styles", new URLSearchParams("q=IPA&page=9"), 3)).toBe("/styles?q=IPA&page=3");
  });
});
