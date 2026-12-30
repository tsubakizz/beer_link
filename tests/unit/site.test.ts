// サイトの名前・title・計測のタグ・SNS 用の画像（src/lib/site.ts）。

import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { absoluteUrl, GTM_ID, gtmIdFor, OG_IMAGE, pageTitle, shareImage, withoutWww } from "#/lib/site.ts";

describe("title 要素", () => {
  it("ページの名前のあとに、サイト名を付ける", () => {
    expect(pageTitle("ビール一覧")).toBe("ビール一覧 | Beer Link");
    expect(pageTitle("見本のIPA", "ビール")).toBe("見本のIPA | ビール | Beer Link");
  });
});

describe("本番の URL", () => {
  it("サイトの中のパスは、本番の URL にする。外の URL は、そのまま", () => {
    expect(absoluteUrl("/beers?page=2")).toBe("https://beer-link.com/beers?page=2");
    expect(absoluteUrl("https://r2.beer-link.com/beers/a.webp")).toBe("https://r2.beer-link.com/beers/a.webp");
  });
});

describe("www からの転送", () => {
  it("www で来たら、www なしの同じ場所へ。? の後ろも残す", () => {
    expect(withoutWww(new URL("https://www.beer-link.com/beers?q=IPA&page=2"))).toBe("https://beer-link.com/beers?q=IPA&page=2");
    expect(withoutWww(new URL("https://www.beer-link.com/"))).toBe("https://beer-link.com/");
  });

  it("ほかのサイトへは飛ばさない", () => {
    expect(new URL(withoutWww(new URL("https://www.beer-link.com//example.com/a"))!).hostname).toBe("beer-link.com");
  });

  it("www なし・検証用・手元は、そのまま", () => {
    for (const url of ["https://beer-link.com/beers", "https://staging.beer-link.com/", "http://localhost:4331/"]) {
      expect(withoutWww(new URL(url))).toBeNull();
    }
  });
});

describe("計測のタグ（GTM）", () => {
  it("本番だけで読み込む。手元と検証用の閲覧は、計測に混ぜない", () => {
    expect(gtmIdFor("production", true)).toBe(GTM_ID);
    expect(gtmIdFor("staging", true)).toBeNull();
    expect(gtmIdFor("local", true)).toBeNull();
  });

  it("管理画面では、本番でも読み込まない", () => {
    expect(gtmIdFor("production", false)).toBeNull();
  });

  it("コンテナの ID の形をしている", () => {
    expect(GTM_ID).toMatch(/^GTM-[A-Z0-9]+$/);
  });
});

describe("SNS で共有したときの画像", () => {
  it("ページの画像がなければ、サイトの画像を大きく出す", () => {
    expect(shareImage()).toEqual({
      url: "https://beer-link.com/og-image.png",
      card: "summary_large_image",
      width: 1200,
      height: 630,
      alt: "Beer Link - 知って繋がる、ビールの楽しさ",
    });
    expect(shareImage(null)).toEqual(shareImage());
  });

  it("ページの画像があれば、それを小さく出す（大きさがまちまちなので、横長の枠には入れない）", () => {
    expect(shareImage("https://r2.beer-link.com/beers/a.webp")).toEqual({ url: "https://r2.beer-link.com/beers/a.webp", card: "summary" });
  });

  it("サイトの画像のファイルがあり、書いてある大きさの PNG になっている", () => {
    const file = new URL(`../../public${OG_IMAGE.path}`, import.meta.url);
    expect(existsSync(file)).toBe(true);
    const png = readFileSync(file);
    // PNG の先頭 8 バイトのあと、IHDR に幅と高さ（4 バイトずつ）が入っている
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(OG_IMAGE.width);
    expect(png.readUInt32BE(20)).toBe(OG_IMAGE.height);
  });
});
