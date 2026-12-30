// 画像の URL と R2 のキー（src/lib/media.ts）。

import { describe, expect, it } from "vitest";
import { isServableMediaKey, mediaUrl } from "#/lib/media.ts";

const BASE = "https://r2.beer-link.com";

describe("画像の URL", () => {
  it("キーを公開用のドメインとつなぐ", () => {
    expect(mediaUrl(BASE, "beers/0123abcd.webp")).toBe("https://r2.beer-link.com/beers/0123abcd.webp");
    expect(mediaUrl(`${BASE}/`, "/breweries/a b.webp")).toBe("https://r2.beer-link.com/breweries/a%20b.webp");
  });

  it("手元と検証用は、Worker の /media につなぐ", () => {
    expect(mediaUrl("/media", "reviews/0123abcd.webp")).toBe("/media/reviews/0123abcd.webp");
  });

  it("URL はそのまま", () => {
    expect(mediaUrl(BASE, "https://example.com/a.png")).toBe("https://example.com/a.png");
  });
});

describe("/media で配ってよいキー", () => {
  it("フォルダの下のキーは配る", () => {
    expect(isServableMediaKey("beers/0123abcd.webp")).toBe(true);
    expect(isServableMediaKey("logo.webp")).toBe(true);
  });

  it("空・上へたどるもの・空の区切り・デコードされずに残った %（%2F など）・バックスラッシュは断る", () => {
    for (const key of [undefined, "", "/a.webp", "../a.webp", "a/../b.webp", "a//b.webp", "./a.webp", "a/", "x".repeat(1025), "..%2Fsecret", "a%2F..%2Fb.webp", "..\\a.webp"]) {
      expect(isServableMediaKey(key), String(key)).toBe(false);
    }
  });
});
