// 詳細ページに出す項目の組み立て（src/lib/detail-facts.ts）、構造化データ（src/lib/structured-data.ts）、
// ファイルと管理画面で同じにする決まり（src/lib/field-rules.ts）。

import { describe, expect, it } from "vitest";
import { alternateNames, formatDay, fullAddress, snsLinks, sourceLinks, streetAddress } from "#/lib/detail-facts.ts";
import { hasHost, isInJapan, parseSupplement, SNS_HOSTS } from "#/lib/field-rules.ts";
import { beerJsonLd, breweryJsonLd, type BeerJsonLdInput, type BreweryJsonLdInput } from "#/lib/structured-data.ts";

describe("名前の別の書き方", () => {
  it("読みと英語名を、書いた順に出す", () => {
    expect(alternateNames("伊勢角屋麦酒", ["いせかどやびーる", "ISEKADO"])).toEqual(["いせかどやびーる", "ISEKADO"]);
    expect(alternateNames("Brewlab.108", ["ぶるーらぼいちまるはち", null])).toEqual(["ぶるーらぼいちまるはち"]);
    expect(alternateNames("見本", [null, undefined, ""])).toEqual([]);
  });

  it("名前と同じ読みのもの（かなの種類・大文字と小文字・記号の違いだけ）は、出さない", () => {
    expect(alternateNames("ヤッホーブルーイング", ["やっほーぶるーいんぐ", "YO-HO BREWING"])).toEqual(["YO-HO BREWING"]);
    expect(alternateNames("Brewlab.108", ["ぶるーらぼいちまるはち", "BREWLAB 108"])).toEqual(["ぶるーらぼいちまるはち"]);
    // 読みと英語名が同じなら、1 つだけ
    expect(alternateNames("見本", ["みほん", "ミホン"])).toEqual(["みほん"]);
  });
});

describe("住所", () => {
  it("都道府県から書いてあっても、市区町村から書いてあっても、都道府県は 1 回だけ出す", () => {
    expect(fullAddress("東京都", "東京都渋谷区代々木2-18-3 1F")).toBe("東京都渋谷区代々木2-18-3 1F");
    expect(fullAddress("兵庫県", "神戸市北区有野町")).toBe("兵庫県神戸市北区有野町");
    // 都道府県と同じ字で始まる市（京都府と京都市）を、取り違えない
    expect(fullAddress("京都府", "京都市中京区")).toBe("京都府京都市中京区");
    expect(streetAddress("東京都", "東京都渋谷区代々木2-18-3 1F")).toBe("渋谷区代々木2-18-3 1F");
    expect(streetAddress("兵庫県", "神戸市北区有野町")).toBe("神戸市北区有野町");
  });

  it("片方しかなければ、あるほうだけ。どちらもなければ null", () => {
    expect(fullAddress("東京都", null)).toBe("東京都");
    expect(fullAddress("東京都", "東京都")).toBe("東京都");
    expect(fullAddress(null, "神戸市北区有野町")).toBe("神戸市北区有野町");
    expect(fullAddress(null, null)).toBeNull();
    expect(streetAddress("東京都", "東京都")).toBeNull();
    expect(streetAddress(null, "")).toBeNull();
  });
});

describe("公式の SNS", () => {
  it("URL のあるものだけを、X・Instagram・Facebook の順に出す", () => {
    expect(snsLinks({ x: null, instagram: "https://www.instagram.com/mihon/", facebook: "https://www.facebook.com/mihon" })).toEqual([
      { label: "Instagram", href: "https://www.instagram.com/mihon/" },
      { label: "Facebook", href: "https://www.facebook.com/mihon" },
    ]);
    expect(snsLinks({ x: "https://twitter.com/mihon", instagram: null, facebook: null })).toEqual([{ label: "X", href: "https://twitter.com/mihon" }]);
    expect(snsLinks({ x: null, instagram: null, facebook: null })).toEqual([]);
  });

  it("その SNS の URL でないもの、http(s) でないものは、出さない", () => {
    expect(snsLinks({ x: "https://example.com/x.com/mihon", instagram: "javascript:alert(1)", facebook: "https://facebook.com.example.com/" })).toEqual([]);
  });

  it("ホストは、頭の www. を除いて比べる。読めない URL は false", () => {
    expect(hasHost("https://www.x.com/a", SNS_HOSTS.x)).toBe(true);
    expect(hasHost("https://mobile.x.com/a", SNS_HOSTS.x)).toBe(false);
    expect(hasHost("x.com/a", SNS_HOSTS.x)).toBe(false);
  });
});

describe("出典", () => {
  it("リンクの文字は、URL から頭の https:// と終わりの / を除いたもの", () => {
    expect(
      sourceLinks([
        { url: "https://example.com/about/", fetched: "2026-12-28", note: "所在地、創業の年" },
        { url: "http://example.com/beers?page=2", fetched: "2026-12-27" },
      ]),
    ).toEqual([
      { href: "https://example.com/about/", text: "example.com/about", note: "所在地、創業の年", fetched: "2026-12-28" },
      { href: "http://example.com/beers?page=2", text: "example.com/beers?page=2", note: null, fetched: "2026-12-27" },
    ]);
  });

  it("形の違うもの、リンクにできない URL は、飛ばす（ページを落とさない）", () => {
    expect(sourceLinks(null)).toEqual([]);
    expect(sourceLinks("https://example.com")).toEqual([]);
    expect(sourceLinks({ url: "https://example.com", fetched: "2026-12-28" })).toEqual([]);
    expect(
      sourceLinks([null, "x", { url: "javascript:alert(1)", fetched: "2026-12-28" }, { url: "https://example.com/a" }, { url: 1, fetched: "2026-12-28" }]),
    ).toEqual([]);
    expect(sourceLinks([{ url: "https://example.com/a", fetched: "2026-12-28", note: 3 }])).toEqual([
      { href: "https://example.com/a", text: "example.com/a", note: null, fetched: "2026-12-28" },
    ]);
  });

  it("日付は、年月日で出す。その形でなければ、そのまま", () => {
    expect(formatDay("2026-12-28")).toBe("2026年12月28日");
    expect(formatDay("2026-01-05")).toBe("2026年1月5日");
    expect(formatDay("2026/12/28")).toBe("2026/12/28");
  });
});

describe("ビールの補足情報", () => {
  it("「見出し：中身」の行を、決まった順に並べる。空の行と、前後の空白は、ないのと同じ", () => {
    expect(parseSupplement("合う料理： 和食 \n\n原材料:麦芽、ホップ\n受賞歴：見本の賞 2025：金賞")).toEqual({
      items: [
        { label: "原材料", text: "麦芽、ホップ" },
        { label: "合う料理", text: "和食" },
        // 中身に「：」があっても、最初の 1 つだけで分ける
        { label: "受賞歴", text: "見本の賞 2025：金賞" },
      ],
      problems: [],
    });
    expect(parseSupplement(null)).toEqual({ items: [], problems: [] });
    expect(parseSupplement("")).toEqual({ items: [], problems: [] });
  });

  it("形の違う行・知らない見出し・中身のない行・2 回目の見出しは、並びに入れずに、不備として返す", () => {
    const { items, problems } = parseSupplement("ただの文\n容量：350ml\nホップ：\n酵母：見本A\n酵母：見本B");
    expect(items).toEqual([{ label: "酵母", text: "見本A" }]);
    expect(problems).toEqual([
      expect.stringMatching(/^「ただの文」は「見出し：中身」の形ではない/),
      expect.stringMatching(/^「容量：350ml」は/),
      expect.stringMatching(/^「ホップ：」は/),
      "「酵母」を 2 回書いている",
    ]);
  });
});

describe("日本の範囲", () => {
  it("緯度と経度を逆に書いたものを、見分けられる", () => {
    expect(isInJapan(35.68, 139.76)).toBe(true);
    expect(isInJapan(26.21, 127.68)).toBe(true);
    expect(isInJapan(43.06, 141.35)).toBe(true);
    expect(isInJapan(139.76, 35.68)).toBe(false);
    expect(isInJapan(48.85, 2.35)).toBe(false);
  });
});

describe("構造化データ：ブルワリー", () => {
  const input: BreweryJsonLdInput = {
    brewery: {
      name: "見本ブルーイング",
      nameKana: null,
      nameEn: null,
      address: null,
      latitude: null,
      longitude: null,
      foundedYear: null,
      websiteUrl: null,
      xUrl: null,
      instagramUrl: null,
      facebookUrl: null,
    },
    prefectureName: null,
    description: "見本の醸造所。",
    url: "https://beer-link.com/breweries/1",
    image: null,
  };

  it("値のない項目は、出さない", () => {
    expect(breweryJsonLd(input)).toEqual({
      "@context": "https://schema.org",
      "@type": "Brewery",
      name: "見本ブルーイング",
      description: "見本の醸造所。",
      url: "https://beer-link.com/breweries/1",
    });
  });

  it("読みと英語名、創業の年、所在地、緯度と経度、公式サイトと SNS を出す", () => {
    const data = breweryJsonLd({
      ...input,
      brewery: {
        ...input.brewery,
        nameKana: "みほんぶるーいんぐ",
        nameEn: "Mihon Brewing",
        address: "見本市見本町1-2-3",
        latitude: 38.36,
        longitude: 140.37,
        foundedYear: 2018,
        websiteUrl: "https://example.com",
        xUrl: "https://x.com/mihon",
        instagramUrl: "https://www.instagram.com/mihon/",
        facebookUrl: null,
      },
      prefectureName: "山形県",
      image: "https://r2.beer-link.com/breweries/admin/logo.png",
    });
    expect(data).toMatchObject({
      alternateName: ["みほんぶるーいんぐ", "Mihon Brewing"],
      foundingDate: "2018",
      image: "https://r2.beer-link.com/breweries/admin/logo.png",
      sameAs: ["https://example.com/", "https://x.com/mihon", "https://www.instagram.com/mihon/"],
      address: { "@type": "PostalAddress", addressCountry: "JP", addressRegion: "山形県", streetAddress: "見本市見本町1-2-3" },
      geo: { "@type": "GeoCoordinates", latitude: 38.36, longitude: 140.37 },
    });
  });

  it("住所が都道府県から書いてあれば、都道府県を除いて出す（addressRegion と重ねない）", () => {
    const data = breweryJsonLd({ ...input, brewery: { ...input.brewery, address: "山形県見本市見本町1-2-3" }, prefectureName: "山形県" });
    expect(data.address).toEqual({
      "@type": "PostalAddress",
      addressCountry: "JP",
      addressRegion: "山形県",
      streetAddress: "見本市見本町1-2-3",
    });
  });

  it("別の書き方が 1 つなら、並びにしない。名前と同じ読みは、出さない", () => {
    expect(breweryJsonLd({ ...input, brewery: { ...input.brewery, nameEn: "Mihon Brewing" } }).alternateName).toBe("Mihon Brewing");
    expect(breweryJsonLd({ ...input, brewery: { ...input.brewery, name: "ミホン", nameKana: "みほん" } })).not.toHaveProperty("alternateName");
  });

  it("リンクにできない URL は、sameAs に入れない。緯度と経度は、両方あるときだけ", () => {
    const data = breweryJsonLd({
      ...input,
      brewery: { ...input.brewery, websiteUrl: "javascript:alert(1)", xUrl: "https://example.com/not-x", latitude: 38.36 },
    });
    expect(data).not.toHaveProperty("sameAs");
    expect(data).not.toHaveProperty("geo");
    expect(data).not.toHaveProperty("address");
  });
});

describe("構造化データ：ビール", () => {
  const input: BeerJsonLdInput = {
    beer: { name: "見本のIPA", nameKana: null, nameEn: null, janCode: null },
    brewery: { name: "見本ブルーイング", url: "https://beer-link.com/breweries/1" },
    category: "IPA",
    description: "見本のビール。",
    url: "https://beer-link.com/beers/1",
    image: null,
    averageRating: null,
    reviewCount: 0,
  };

  it("値のない項目は、出さない。スタイルがなければ、種類は「クラフトビール」", () => {
    expect(beerJsonLd(input)).toEqual({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "見本のIPA",
      description: "見本のビール。",
      url: "https://beer-link.com/beers/1",
      category: "IPA",
      brand: { "@type": "Brand", name: "見本ブルーイング", url: "https://beer-link.com/breweries/1" },
    });
    expect(beerJsonLd({ ...input, category: null }).category).toBe("クラフトビール");
  });

  it("レビューがあれば、評価の集計を出す", () => {
    expect(beerJsonLd({ ...input, averageRating: 4.5, reviewCount: 2 }).aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.5,
      reviewCount: 2,
      bestRating: 5,
      worstRating: 1,
    });
  });

  it("JAN コードは、桁数に合う項目で出す。検査の桁が合わないものは、出さない", () => {
    expect(beerJsonLd({ ...input, beer: { ...input.beer, janCode: "4901234567894" } })).toMatchObject({ gtin13: "4901234567894" });
    expect(beerJsonLd({ ...input, beer: { ...input.beer, janCode: "49123456" } })).toMatchObject({ gtin8: "49123456" });
    const wrong = beerJsonLd({ ...input, beer: { ...input.beer, janCode: "4901234567890" } });
    expect(wrong).not.toHaveProperty("gtin13");
    expect(wrong).not.toHaveProperty("gtin8");
  });

  it("読みと英語名、写真を出す", () => {
    expect(
      beerJsonLd({ ...input, beer: { ...input.beer, nameKana: "みほんのあいぴーえー", nameEn: "Mihon IPA" }, image: "https://r2.beer-link.com/beers/x.jpg" }),
    ).toMatchObject({ alternateName: ["みほんのあいぴーえー", "Mihon IPA"], image: "https://r2.beer-link.com/beers/x.jpg" });
  });
});
