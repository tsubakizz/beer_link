// 管理画面で共通に使うもの（src/lib/admin.ts）と、フォームの入力の確かめ（src/lib/admin-forms.ts）。

import { describe, expect, it } from "vitest";
import {
  adminListParams,
  contactTransitions,
  readAdminListQuery,
  readContactListQuery,
  replyMailto,
  reviewStatus,
  STATUS_BADGES,
  STATUS_LABELS,
} from "#/lib/admin.ts";
import {
  beerFormValues,
  breweryFormValues,
  DESCRIPTION_MAX,
  EMPTY_BEER_FORM,
  EMPTY_BREWERY_FORM,
  EMPTY_STYLE_FORM,
  OTHER_NAMES_MAX,
  parseBeerForm,
  parseBreweryForm,
  parseStyleForm,
  readBeerFormValues,
  readBreweryFormValues,
  readStyleFormValues,
  splitOtherNames,
  STYLE_RANGES,
  styleFormValues,
} from "#/lib/admin-forms.ts";
import type { BeerStyle } from "#/lib/db/schema/beer-styles.ts";
import type { Beer } from "#/lib/db/schema/beers.ts";
import type { Brewery } from "#/lib/db/schema/breweries.ts";
import { REVIEW_STATUSES } from "#/lib/db/schema/columns.ts";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
};

const AT = new Date("2025-01-02T03:04:05Z");

describe("一覧の絞り込み", () => {
  it("状態・キーワード・ページを読む。読めない値は、ないものとして扱う", () => {
    expect(readAdminListQuery(new URLSearchParams("status=pending&q=%20IPA%20&page=3"))).toEqual({ status: "pending", q: "IPA", page: 3 });
    expect(readAdminListQuery(new URLSearchParams("status=all&q=&page=abc"))).toEqual({ status: null, q: null, page: 1 });
    expect(readAdminListQuery(new URLSearchParams())).toEqual({ status: null, q: null, page: 1 });
  });

  it("? の後ろにする。page は含めない", () => {
    expect(adminListParams({ status: "rejected", q: "や ま" }).toString()).toBe("status=rejected&q=%E3%82%84+%E3%81%BE");
    expect(adminListParams({ status: null, q: null }).toString()).toBe("");
  });

  it("どの状態にも、呼び名と色がある", () => {
    for (const status of REVIEW_STATUSES) {
      expect(STATUS_LABELS[status], status).toBeTruthy();
      expect(STATUS_BADGES[status], status).toMatch(/^badge-/);
      expect(reviewStatus(status)).toBe(status);
    }
    expect(reviewStatus("deleted")).toBeNull();
    expect(reviewStatus(null)).toBeNull();
  });
});

describe("お問い合わせ", () => {
  it("開いたときは、未対応の 1 ページ目", () => {
    expect(readContactListQuery(new URLSearchParams())).toEqual({ status: "pending", page: 1 });
    expect(readContactListQuery(new URLSearchParams("status=closed&page=2"))).toEqual({ status: "closed", page: 2 });
    expect(readContactListQuery(new URLSearchParams("status=approved"))).toEqual({ status: "pending", page: 1 });
  });

  it("いまの状態から押せるボタン。未対応のほかからは、未対応に戻せる", () => {
    const next = (status: Parameters<typeof contactTransitions>[0]) => contactTransitions(status).map((transition) => transition.status);
    expect(next("pending")).toEqual(["read", "replied", "closed"]);
    expect(next("read")).toEqual(["replied", "closed", "pending"]);
    expect(next("replied")).toEqual(["closed", "pending"]);
    expect(next("closed")).toEqual(["pending"]);
    expect(contactTransitions("closed")[0]?.label).toBe("未対応に戻す");
  });

  it("返信のリンクは、宛先の @ を残し、件名の記号を逃がす", () => {
    expect(replyMailto("taro@example.com", "質問 & お願い?")).toBe("mailto:taro@example.com?subject=Re%3A%20%E8%B3%AA%E5%95%8F%20%26%20%E3%81%8A%E9%A1%98%E3%81%84%3F");
    expect(replyMailto("a+b@example.com?cc=x@example.com", "x")).toBe("mailto:a%2Bb@example.com%3Fcc%3Dx@example.com?subject=Re%3A%20x");
  });
});

describe("ビールのフォーム", () => {
  const filled = {
    name: " よなよなエール ",
    brewery_id: "3",
    style_id: "12",
    custom_style_text: " フルーツエール ",
    abv: "5.5",
    ibu: "41",
    short_description: " 短い ",
    description: " 1 行目\r\n2 行目 ",
    official_url: "https://example.com/beer",
    amazon_url: "https://www.amazon.co.jp/dp/x?tag=y",
    rakuten_url: "",
    other_shop_url: "",
    status: "pending",
  };
  const parse = (values: Record<string, string>) => parseBeerForm(readBeerFormValues(form({ ...filled, ...values })));

  it("前後の空白を取り、空の欄は null にする。改行は \\n にそろえる", () => {
    expect(parse({})).toEqual({
      ok: true,
      input: {
        name: "よなよなエール",
        breweryId: 3,
        styleId: 12,
        customStyleText: "フルーツエール",
        abv: 5.5,
        ibu: 41,
        shortDescription: "短い",
        description: "1 行目\n2 行目",
        officialUrl: "https://example.com/beer",
        amazonUrl: "https://www.amazon.co.jp/dp/x?tag=y",
        rakutenUrl: null,
        otherShopUrl: null,
        status: "pending",
      },
    });
    expect(parse({ style_id: "", custom_style_text: "", abv: "", ibu: "", short_description: "", description: "" })).toMatchObject({
      ok: true,
      input: { styleId: null, customStyleText: null, abv: null, ibu: null, shortDescription: null, description: null },
    });
  });

  it("名前とブルワリーは必須。読めない番号・状態は断る", () => {
    expect(parse({ name: " " })).toEqual({ ok: false, error: "ビール名を入力してください" });
    expect(parse({ name: "あ".repeat(101) })).toEqual({ ok: false, error: "ビール名は100文字以内で入力してください" });
    expect(parse({ brewery_id: "" })).toEqual({ ok: false, error: "ブルワリーを選択してください" });
    expect(parse({ style_id: "1 OR 1=1" })).toEqual({ ok: false, error: "スタイルを選び直してください" });
    expect(parse({ status: "deleted" })).toEqual({ ok: false, error: "状態を選び直してください" });
    expect(parse({ status: "" })).toMatchObject({ ok: false });
  });

  it("数は、範囲の中だけ。度数は小数 2 桁まで、IBU は整数", () => {
    expect(parse({ abv: "0" })).toMatchObject({ ok: true, input: { abv: 0 } });
    expect(parse({ abv: "-0" })).toMatchObject({ ok: true, input: { abv: 0 } });
    expect(parse({ abv: "100" })).toMatchObject({ ok: true, input: { abv: 100 } });
    expect(parse({ abv: "4.55" })).toMatchObject({ ok: true, input: { abv: 4.55 } });
    const abvError = "ABVは、0〜100 の数（小数は 2 桁まで）で入力してください";
    for (const abv of ["100.01", "-1", "4.555", "5%", "1e2", "０"]) {
      expect(parse({ abv }), abv).toEqual({ ok: false, error: abvError });
    }
    expect(parse({ ibu: "200" })).toMatchObject({ ok: true, input: { ibu: 200 } });
    for (const ibu of ["201", "40.5", "-1", "abc"]) {
      expect(parse({ ibu }), ibu).toEqual({ ok: false, error: "IBUは、0〜200 の整数で入力してください" });
    }
  });

  it("URL は http(s) だけ。長すぎる欄は断る", () => {
    for (const url of ["javascript:alert(1)", "example.com", "ftp://example.com/x", "//example.com"]) {
      expect(parse({ official_url: url }), url).toEqual({ ok: false, error: "公式サイト URLは、http:// か https:// で始まる URL を入力してください" });
    }
    expect(parse({ rakuten_url: "data:text/html,x" })).toMatchObject({ ok: false, error: expect.stringContaining("楽天 URL") });
    expect(parse({ other_shop_url: `https://example.com/${"a".repeat(2000)}` })).toMatchObject({ ok: false });
    expect(parse({ short_description: "あ".repeat(101) })).toEqual({ ok: false, error: "短い説明は100文字以内で入力してください" });
    expect(parse({ short_description: "1 行目\n2 行目" })).toMatchObject({ ok: false, error: "短い説明に使えない文字が入っています" });
    expect(parse({ description: "あ".repeat(DESCRIPTION_MAX + 1) })).toMatchObject({ ok: false });
    expect(parse({ description: "あ".repeat(DESCRIPTION_MAX) })).toMatchObject({ ok: true });
  });

  it("不備がいくつあっても、上の欄のものを 1 つ返す", () => {
    expect(parse({ name: "", brewery_id: "", abv: "abc" })).toEqual({ ok: false, error: "ビール名を入力してください" });
    expect(parse({ abv: "abc", official_url: "x" })).toMatchObject({ error: expect.stringContaining("ABV") });
  });

  it("「保存して確認済みにする」で送られたら、選んである状態にかかわらず、確認済み", () => {
    expect(parse({ approve: "1", status: "rejected" })).toMatchObject({ ok: true, input: { status: "approved" } });
    expect(readBeerFormValues(form({ status: "pending" })).status).toBe("pending");
  });

  it("いまのビールを、フォームの値にして、読み直すと、同じ値に戻る", () => {
    const beer: Beer = {
      id: 7,
      name: "見本のビール",
      nameKana: null,
      nameEn: null,
      shortDescription: null,
      description: "1 行目\n2 行目",
      breweryId: 3,
      styleId: null,
      customStyleText: null,
      abv: 4.5,
      ibu: 0,
      availability: null,
      janCode: null,
      imageKey: "beers/x.webp",
      amazonUrl: null,
      rakutenUrl: "https://item.rakuten.co.jp/x",
      officialUrl: null,
      otherShopUrl: null,
      status: "rejected",
      submittedBy: "u1",
      importKey: null,
      sources: null,
      verifiedOn: null,
      createdAt: AT,
      updatedAt: AT,
    };
    const values = beerFormValues(beer);
    expect(values).toMatchObject({ breweryId: "3", styleId: "", abv: "4.5", ibu: "0", status: "rejected" });
    const parsed = parseBeerForm(values);
    expect(parsed).toMatchObject({ ok: true, input: { name: beer.name, breweryId: 3, styleId: null, abv: 4.5, ibu: 0, description: beer.description, rakutenUrl: beer.rakutenUrl, status: "rejected" } });
  });

  it("新しく作るフォームは、はじめから確認済み", () => {
    expect(EMPTY_BEER_FORM.status).toBe("approved");
    expect(EMPTY_BREWERY_FORM.status).toBe("approved");
    expect(EMPTY_STYLE_FORM.status).toBe("approved");
  });
});

describe("ブルワリーのフォーム", () => {
  const filled = {
    name: "見本ブルーイング",
    prefecture_id: "13",
    address: " 見本区1-2-3 ",
    website_url: "https://example.com",
    short_description: "",
    description: "",
    official_shop_url: "https://example.com/shop",
    amazon_url: "",
    rakuten_url: "",
    other_shop_url: "",
    status: "approved",
  };
  const parse = (values: Record<string, string>) => parseBreweryForm(readBreweryFormValues(form({ ...filled, ...values })));

  it("名前のほかは任意", () => {
    expect(parse({})).toEqual({
      ok: true,
      input: {
        name: "見本ブルーイング",
        prefectureId: 13,
        address: "見本区1-2-3",
        websiteUrl: "https://example.com",
        shortDescription: null,
        description: null,
        officialShopUrl: "https://example.com/shop",
        amazonUrl: null,
        rakutenUrl: null,
        otherShopUrl: null,
        status: "approved",
      },
    });
    expect(parse({ prefecture_id: "", address: "", website_url: "", official_shop_url: "" })).toMatchObject({
      ok: true,
      input: { prefectureId: null, address: null, websiteUrl: null, officialShopUrl: null },
    });
  });

  it("不備は断る", () => {
    expect(parse({ name: "" })).toEqual({ ok: false, error: "ブルワリー名を入力してください" });
    expect(parse({ prefecture_id: "東京" })).toEqual({ ok: false, error: "都道府県を選び直してください" });
    expect(parse({ address: "あ".repeat(201) })).toEqual({ ok: false, error: "住所は200文字以内で入力してください" });
    expect(parse({ official_shop_url: "javascript:alert(1)" })).toEqual({
      ok: false,
      error: "公式ショップ URLは、http:// か https:// で始まる URL を入力してください",
    });
  });

  it("いまのブルワリーを、フォームの値にする", () => {
    const brewery: Brewery = {
      id: 2,
      name: "見本ブルーイング",
      nameKana: null,
      nameEn: null,
      shortDescription: "短い",
      description: null,
      prefectureId: null,
      address: null,
      latitude: null,
      longitude: null,
      foundedYear: null,
      operatingStatus: "open",
      websiteUrl: "https://example.com",
      xUrl: null,
      instagramUrl: null,
      facebookUrl: null,
      imageKey: null,
      imagePermission: null,
      officialShopUrl: null,
      amazonUrl: null,
      rakutenUrl: null,
      otherShopUrl: null,
      status: "pending",
      submittedBy: null,
      importKey: null,
      sources: null,
      verifiedOn: null,
      createdAt: AT,
      updatedAt: AT,
    };
    expect(breweryFormValues(brewery)).toEqual({ ...EMPTY_BREWERY_FORM, name: "見本ブルーイング", shortDescription: "短い", websiteUrl: "https://example.com", status: "pending" });
  });
});

describe("スタイルのフォーム", () => {
  const filled = {
    name: "ペールエール",
    origin: "イギリス",
    short_description: "",
    description: "説明",
    history: "",
    other_names: " Pale Ale \r\n\r\nペール・エール\nPale Ale\nペールエール",
    bitterness: "3",
    sweetness: "0",
    body: "",
    aroma: "5",
    sourness: "1",
    abv_min: "4.5",
    abv_max: "6.2",
    ibu_min: "20",
    ibu_max: "40",
    srm_min: "",
    srm_max: "",
    serving_temp_min: "-2",
    serving_temp_max: "8",
    status: "approved",
  };
  const parse = (values: Record<string, string>) => parseStyleForm(readStyleFormValues(form({ ...filled, ...values })));

  it("味は 0〜5（空は、未設定）。スペックは幅で持つ。別名は 1 行に 1 つ", () => {
    expect(parse({})).toEqual({
      ok: true,
      input: {
        name: "ペールエール",
        origin: "イギリス",
        shortDescription: null,
        description: "説明",
        history: null,
        otherNames: ["Pale Ale", "ペール・エール"],
        bitterness: 3,
        sweetness: 0,
        body: null,
        aroma: 5,
        sourness: 1,
        abvMin: 4.5,
        abvMax: 6.2,
        ibuMin: 20,
        ibuMax: 40,
        srmMin: null,
        srmMax: null,
        servingTempMin: -2,
        servingTempMax: 8,
        status: "approved",
      },
    });
  });

  it("別名：空の行、同じ名前の 2 つ目、スタイル名と同じものは除く。数と長さに上限がある", () => {
    expect(splitOtherNames("a\n\n b \na\nIPA", "IPA")).toEqual(["a", "b"]);
    expect(splitOtherNames("", "IPA")).toEqual([]);
    const many = Array.from({ length: OTHER_NAMES_MAX + 1 }, (_, index) => `別名 ${index}`).join("\n");
    expect(parse({ other_names: many })).toEqual({ ok: false, error: `別名は${OTHER_NAMES_MAX}個までにしてください` });
    expect(parse({ other_names: many.split("\n").slice(1).join("\n") })).toMatchObject({ ok: true });
    expect(parse({ other_names: "あ".repeat(101) })).toEqual({ ok: false, error: "別名は100文字以内で入力してください" });
    expect(parse({ other_names: "タブ\tつき" })).toEqual({ ok: false, error: "別名に使えない文字が入っています" });
  });

  it("味と数の範囲の外、最小が最大を超える幅は断る", () => {
    expect(parse({ bitterness: "6" })).toEqual({ ok: false, error: "苦味は、0〜5 の間で選んでください" });
    expect(parse({ sourness: "-1" })).toMatchObject({ ok: false, error: expect.stringContaining("酸味") });
    expect(parse({ aroma: "2.5" })).toMatchObject({ ok: false });
    expect(parse({ abv_min: "7", abv_max: "6" })).toEqual({ ok: false, error: "ABV（%）は、最小が最大を超えないように入力してください" });
    expect(parse({ abv_min: "6", abv_max: "6" })).toMatchObject({ ok: true });
    expect(parse({ abv_min: "6", abv_max: "" })).toMatchObject({ ok: true, input: { abvMin: 6, abvMax: null } });
    expect(parse({ srm_max: "101" })).toEqual({ ok: false, error: "SRMの最大は、0〜100 の整数で入力してください" });
    expect(parse({ serving_temp_min: "-11" })).toMatchObject({ ok: false, error: expect.stringContaining("適温（°C）の最小") });
    expect(parse({ ibu_min: "20.5" })).toMatchObject({ ok: false });
    expect(parse({ name: "" })).toEqual({ ok: false, error: "スタイル名を入力してください" });
    expect(parse({ origin: "あ".repeat(101) })).toMatchObject({ ok: false, error: "発祥地は100文字以内で入力してください" });
  });

  it("スペックの欄は、表の列と 1 つずつ対応する", () => {
    expect(STYLE_RANGES.map((range) => [range.key, range.field])).toEqual([
      ["abv", "abv"],
      ["ibu", "ibu"],
      ["srm", "srm"],
      ["servingTemp", "serving_temp"],
    ]);
    for (const { key } of STYLE_RANGES) {
      expect(EMPTY_STYLE_FORM, key).toHaveProperty(`${key}Min`, "");
      expect(EMPTY_STYLE_FORM, key).toHaveProperty(`${key}Max`, "");
    }
  });

  it("いまのスタイルを、フォームの値にして、読み直すと、同じ値に戻る", () => {
    const style: BeerStyle = {
      id: 5,
      name: "ランビック",
      shortDescription: "自然発酵",
      description: null,
      bitterness: 0,
      sweetness: 1,
      body: null,
      aroma: 5,
      sourness: 5,
      history: "1 行目\n2 行目",
      origin: "ベルギー",
      abvMin: 5,
      abvMax: 6.5,
      ibuMin: 0,
      ibuMax: 10,
      srmMin: null,
      srmMax: null,
      servingTempMin: 8,
      servingTempMax: 12,
      status: "approved",
      submittedBy: null,
      createdAt: AT,
      updatedAt: AT,
    };
    const values = styleFormValues(style, ["Lambic", "ランビーク"]);
    expect(values).toMatchObject({ bitterness: "0", body: "", abvMax: "6.5", ibuMin: "0", srmMin: "", otherNames: "Lambic\nランビーク" });
    const parsed = parseStyleForm(values);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    const { otherNames, ...input } = parsed.input;
    expect(otherNames).toEqual(["Lambic", "ランビーク"]);
    expect(style).toMatchObject(input);
  });
});
