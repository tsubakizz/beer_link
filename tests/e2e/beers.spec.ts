// ビールの一覧・専用の一覧（スタイル別など）・詳細。データは見本（tests/fixtures/sample-data.ts）。

import { expect, test } from "@playwright/test";
import {
  SAMPLE_BEER,
  SAMPLE_BEER_COUNT,
  SAMPLE_BREWERY,
  SAMPLE_LIGHT_BEER,
  SAMPLE_OTHER_STYLE_BEER,
  SAMPLE_SOURCE,
  SAMPLE_SOURCE_SHOWN,
  SAMPLE_STYLE,
  SAMPLE_USER,
} from "#tests/fixtures/sample-data.ts";

const cards = 'main a[href^="/beers/"] h3';

test("ビールの一覧が開き、公開のものだけが、名前の順に並ぶ", async ({ page }) => {
  const response = await page.goto("/beers");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("ビール一覧 | Beer Link");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ビール一覧");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://beer-link.com/beers");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByTestId("total-count")).toHaveText(`全${SAMPLE_BEER_COUNT}件`);
  await expect(page.locator(cards)).toHaveText([SAMPLE_BEER.name, SAMPLE_OTHER_STYLE_BEER.name, SAMPLE_LIGHT_BEER.name]);
  await expect(page.getByRole("main")).not.toContainText("申請中");
  // 「その他」のスタイルは、自分で書いた名前で出る
  await expect(page.locator(`main a[href="/beers/${SAMPLE_OTHER_STYLE_BEER.id}"]`)).toContainText(SAMPLE_OTHER_STYLE_BEER.customStyleText);
});

test("選択肢は、ビールのあるものだけ。「その他」のスタイルは出ない", async ({ page }) => {
  await page.goto("/beers");
  await expect(page.getByLabel("スタイル").locator("option")).toHaveText(["すべて", SAMPLE_STYLE.name, "見本スタイル 01"]);
  await expect(page.getByLabel("都道府県").locator("option")).toHaveText(["すべて", SAMPLE_BREWERY.prefectureName]);
  await expect(page.getByLabel("苦味").locator("option")).toHaveText(["すべて", "弱め", "強め"]);
  await expect(page.getByLabel("アルコール度数").locator("option")).toHaveText(["すべて", "弱め", "普通"]);
});

test("1 つだけ選ぶと、専用のページへ進む（検索に載せるページ）。2 つ目を選ぶと、絞り込みの一覧に戻る", async ({ page }) => {
  await page.goto("/beers");
  await page.getByLabel("スタイル").selectOption({ label: SAMPLE_STYLE.name });
  await expect(page).toHaveURL(new RegExp(`/beers/style/${SAMPLE_STYLE.id}$`));
  await expect(page).toHaveTitle(`${SAMPLE_STYLE.name}のビール一覧 | Beer Link`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${SAMPLE_STYLE.name}のビール一覧`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://beer-link.com/beers/style/${SAMPLE_STYLE.id}`);
  await expect(page.getByText("スタイルで絞り込み中")).toBeVisible();
  await expect(page.locator(cards)).toHaveText([SAMPLE_BEER.name]);
  await expect(page.getByRole("link", { name: `${SAMPLE_STYLE.name}について詳しく見る →` })).toHaveAttribute("href", `/styles/${SAMPLE_STYLE.id}`);
  await expect(page.getByLabel("スタイル")).toHaveValue(String(SAMPLE_STYLE.id));

  await page.getByLabel("アルコール度数").selectOption({ label: "普通" });
  await expect(page).toHaveURL(new RegExp(`/beers\\?style=${SAMPLE_STYLE.id}&abv=medium$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ビール一覧");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.getByText("フィルター適用中")).toBeVisible();
  await expect(page.locator(cards)).toHaveText([SAMPLE_BEER.name]);

  await page.getByRole("link", { name: "クリア" }).click();
  await expect(page).toHaveURL(/\/beers$/);
});

test("専用のページ（ブルワリー・都道府県・苦味・度数）が、それぞれの見出しで開く", async ({ page }) => {
  const pages = [
    { path: `/beers/brewery/${SAMPLE_BREWERY.id}`, heading: `${SAMPLE_BREWERY.name}のビール一覧`, note: "ブルワリーで絞り込み中", count: 2 },
    {
      path: `/beers/prefecture/${SAMPLE_BREWERY.prefectureId}`,
      heading: `${SAMPLE_BREWERY.prefectureName}のビール一覧`,
      note: "都道府県で絞り込み中",
      count: 2,
    },
    { path: "/beers/bitterness/strong", heading: "苦味強めのビール一覧", note: "苦味で絞り込み中", count: 1 },
    { path: "/beers/abv/light", heading: "アルコール度数弱めのビール一覧", note: "アルコール度数で絞り込み中", count: 1 },
  ];
  for (const { path, heading, note, count } of pages) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page).toHaveTitle(`${heading} | Beer Link`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://beer-link.com${path}`);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.getByText(note)).toBeVisible();
    await expect(page.getByTestId("total-count")).toHaveText(`全${count}件`);
  }
});

test("キーワードで絞り込むと、検索に載せない。空の欄は URL に残らない", async ({ page }) => {
  await page.goto("/beers");
  await page.getByLabel("キーワード検索").fill("ライト");
  await page.getByRole("button", { name: "検索" }).click();
  await expect(page).toHaveURL(/\/beers\?q=[^&]+$/);
  await expect(page.locator(cards)).toHaveText([SAMPLE_LIGHT_BEER.name]);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");

  await page.goto("/beers?q=" + encodeURIComponent("どこにもないビール"));
  await expect(page.getByText("条件に合うビールが見つかりませんでした")).toBeVisible();
});

test("ビールのない専用のページ、ない番号、ないページ番号は 404。旧版の一覧の URL は、いまの URL へ", async ({ request }) => {
  const missing = [
    "/beers/style/2",
    "/beers/style/100",
    "/beers/style/999999",
    "/beers/brewery/2",
    "/beers/brewery/4",
    "/beers/prefecture/47",
    "/beers/bitterness/medium",
    "/beers/bitterness/bitter",
    "/beers/abv/strong",
    "/beers?page=99",
    "/beers/999999",
    "/beers/4",
    "/beers/5",
    "/beers/abc",
  ];
  for (const path of missing) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  const moved = await request.get(`/beers/style-${SAMPLE_STYLE.id}`, { maxRedirects: 0 });
  expect(moved.status()).toBe(301);
  expect(moved.headers().location).toBe(`/beers/style/${SAMPLE_STYLE.id}`);
});

test("ログインが要る所を押すと、ログインが必要なことを出す", async ({ page }) => {
  await page.goto("/beers");
  const dialog = page.getByRole("dialog", { name: "ログインが必要です" });
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "+ ビールを追加" }).click();
  await expect(dialog).toBeVisible();
  // ログインしたあと、押した所（ビールの申請）へ進めるように、行き先を付ける
  await expect(dialog.getByRole("link", { name: "ログイン" })).toHaveAttribute("href", "/login?next=%2Fsubmit%2Fbeer");
  await expect(dialog.getByRole("link", { name: "会員登録" })).toHaveAttribute("href", "/register?next=%2Fsubmit%2Fbeer");
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();
});

test("詳細に、紹介・スペック・スタイルの説明・レビュー・購入先・ほかのビール・関連する一覧が出る", async ({ page }) => {
  await page.goto("/beers");
  await page.locator(`main a[href="/beers/${SAMPLE_BEER.id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/beers/${SAMPLE_BEER.id}$`));
  await expect(page).toHaveTitle(`${SAMPLE_BEER.name} | ${SAMPLE_BREWERY.name} | Beer Link`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(SAMPLE_BEER.name);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://beer-link.com/beers/${SAMPLE_BEER.id}`);
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: SAMPLE_BREWERY.name, exact: true })).toHaveAttribute("href", `/breweries/${SAMPLE_BREWERY.id}`);
  await expect(main.getByRole("link", { name: SAMPLE_STYLE.name, exact: true })).toHaveAttribute("href", `/styles/${SAMPLE_STYLE.id}`);
  await expect(main).toContainText("ABV: 6.50%");
  await expect(main).toContainText("IBU: 55");
  // 紹介は、長いほう（description）があれば、そちらを出す
  await expect(page.getByTestId("introduction")).toContainText("ホップの香りが強く、苦味もしっかりしています。");

  // 補足情報は、決まった順（原材料が先）で出る。知らない見出しの行は、出ない
  const supplement = page.getByTestId("supplement");
  await expect(supplement.locator("dt")).toHaveText(["原材料", "合う料理"]);
  await expect(supplement.locator("dd")).toHaveText(["麦芽、見本のホップ", "見本の唐揚げ"]);
  await expect(main).not.toContainText("出ないはずの文");

  // スタイルの説明：解説のひとことと特徴、目安の幅との比べ。スタイルの話で、このビールの話ではないことを添える
  const styleSection = page.getByTestId("beer-style");
  await expect(styleSection.getByRole("heading", { name: `${SAMPLE_STYLE.name}というスタイル` })).toBeVisible();
  await expect(styleSection).toContainText(SAMPLE_STYLE.summary);
  await expect(styleSection).toContainText("柑橘のような香り。");
  await expect(styleSection.getByRole("row", { name: /度数/ })).toContainText("5.50%〜7.50%（目安の範囲内）");
  await expect(styleSection.getByRole("row", { name: /IBU/ })).toContainText("40〜70（目安の範囲内）");
  await expect(styleSection).toContainText("このビールの香りや味は、これと違うことがあります。");
  await expect(styleSection.getByRole("link", { name: "詳しく見る →" })).toHaveAttribute("href", `/styles/${SAMPLE_STYLE.id}`);

  await expect(page.getByTestId("average-rating")).toContainText(SAMPLE_BEER.averageRating);
  await expect(page.getByTestId("average-rating")).toContainText(`(${SAMPLE_BEER.reviewCount} レビュー)`);
  await expect(page.getByRole("heading", { name: `${SAMPLE_STYLE.name}の典型的な味わい` })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ユーザーレビュー平均" })).toBeVisible();
  await expect(page.getByTestId("flavor-radar")).toHaveCount(2);

  await expect(page.getByRole("heading", { name: `レビュー (${SAMPLE_BEER.reviewCount})` })).toBeVisible();
  const reviews = page.getByTestId("review");
  await expect(reviews).toHaveCount(SAMPLE_BEER.reviewCount);
  // 新しい順。名前のない会員は「匿名ユーザー」
  await expect(reviews.nth(0)).toContainText("匿名ユーザー");
  await expect(reviews.nth(0)).toContainText("2025年3月4日");
  await expect(reviews.nth(1)).toContainText(SAMPLE_USER.displayName);
  await expect(reviews.nth(1)).toContainText("また飲みたい。");

  const shops = page.getByTestId("shop-links");
  await expect(shops.getByRole("heading", { name: "このビールを購入" })).toBeVisible();
  // アフィリエイトのリンクには「PR」が付き、広告であることを下に書く。公式サイトには付かない
  const official = shops.getByRole("link", { name: "公式サイト" });
  const rakuten = shops.getByRole("link", { name: "楽天" });
  await expect(official).toHaveAttribute("rel", "noopener noreferrer");
  await expect(official.getByTestId("shop-pr")).toHaveCount(0);
  await expect(rakuten).toHaveAttribute("rel", "sponsored noopener noreferrer");
  await expect(rakuten.getByTestId("shop-pr")).toHaveText("PR");
  await expect(shops.getByTestId("shop-ad-note")).toContainText("アフィリエイト広告");
  await expect(shops.getByTestId("shop-ad-note").getByRole("link", { name: "詳しく" })).toHaveAttribute("href", "/privacy#affiliate");

  // 押すと、計測に知らせる（外のサイトへは進ませない）
  await page.evaluate(() => document.addEventListener("click", (event) => event.preventDefault(), true));
  await rakuten.click();
  const sent = await page.evaluate(() => (window as unknown as { dataLayer?: Array<Record<string, unknown>> }).dataLayer ?? []);
  expect(sent.filter((item) => item.event === "shop_click")).toEqual([
    { event: "shop_click", shop_kind: "rakuten", shop_affiliate: true, shop_host: "hb.afl.rakuten.co.jp", shop_page: `/beers/${SAMPLE_BEER.id}` },
  ]);

  // 造っているブルワリーの紹介と、ほかのビール。同じスタイルのビールがほかになければ、その枠は出ない
  const sameBrewery = page.getByTestId("same-brewery");
  await expect(sameBrewery).toContainText("見本の醸造所。");
  await expect(sameBrewery.getByRole("heading", { level: 3 })).toHaveText([SAMPLE_LIGHT_BEER.name]);
  await expect(sameBrewery.getByRole("link", { name: "すべて見る →" })).toHaveAttribute("href", `/beers/brewery/${SAMPLE_BREWERY.id}`);
  await expect(page.getByTestId("same-style")).toHaveCount(0);

  await expect(main.getByRole("link", { name: "苦味強めのビール一覧 →" })).toHaveAttribute("href", "/beers/bitterness/strong");
  await expect(main.getByRole("link", { name: "アルコール度数普通のビール一覧 →" })).toHaveAttribute("href", "/beers/abv/medium");
  await expect(main.getByRole("link", { name: `${SAMPLE_STYLE.name}のビール一覧 →` })).toHaveAttribute("href", `/beers/style/${SAMPLE_STYLE.id}`);
});

test("短い紹介文しかないビールでも、詳細に紹介が出る。解説のないスタイルでも、目安との比べが出る", async ({ page }) => {
  await page.goto(`/beers/${SAMPLE_LIGHT_BEER.id}`);
  await expect(page.getByTestId("introduction")).toHaveText("軽い、見本のビール。");
  const styleSection = page.getByTestId("beer-style");
  await expect(styleSection).toContainText("見本のスタイル（1）。");
  await expect(styleSection.getByRole("row", { name: /IBU/ })).toContainText("10〜20（目安の範囲内）");
});

test("レビューがなければ、まだないことを出す。「その他」のスタイルには、リンクも味の図も付けない", async ({ page }) => {
  await page.goto(`/beers/${SAMPLE_OTHER_STYLE_BEER.id}`);
  await expect(page.getByText("まだレビューがありません")).toBeVisible();
  await expect(page.getByRole("button", { name: "最初のレビューを書く" })).toBeVisible();
  await expect(page.getByTestId("average-rating")).toHaveCount(0);
  await expect(page.getByTestId("flavor-radar")).toHaveCount(0);
  await expect(page.getByTestId("shop-links")).toHaveCount(0);
  // 紹介文も、スタイルの説明も、ほかのビールもないときは、空の枠を出さない
  for (const testId of ["introduction", "supplement", "beer-style", "same-brewery", "same-style"]) {
    await expect(page.getByTestId(testId), testId).toHaveCount(0);
  }
  const main = page.getByRole("main");
  await expect(main).toContainText(SAMPLE_OTHER_STYLE_BEER.customStyleText);
  await expect(main.locator('a[href^="/styles/"]')).toHaveCount(0);
  await expect(main.locator('a[href^="/beers/style/"]')).toHaveCount(0);
  await expect(main.locator('a[href^="/beers/prefecture/"]')).toHaveCount(0);
});

test("集めたデータの項目（読み・英語名・提供の別・出典と確かめた日）が、詳細に出る", async ({ page }) => {
  await page.goto(`/beers/${SAMPLE_BEER.id}`);
  await expect(page.getByTestId("alternate-names")).toHaveText(`${SAMPLE_BEER.nameKana} ／ ${SAMPLE_BEER.nameEn}`);
  await expect(page.getByTestId("availability")).toHaveText("定番");
  // 営業中のブルワリーの名前には、印を付けない
  await expect(page.getByRole("main")).not.toContainText("（閉業）");

  const sources = page.getByTestId("sources");
  await expect(sources.getByRole("heading", { name: "この情報の出典" })).toBeVisible();
  await expect(sources.getByRole("link", { name: SAMPLE_SOURCE_SHOWN.text })).toHaveAttribute("href", SAMPLE_SOURCE.url);
  await expect(sources).toContainText(`${SAMPLE_SOURCE_SHOWN.fetched}に確認`);
  await expect(sources).toContainText(`最終確認日：${SAMPLE_SOURCE_SHOWN.verified}`);
});

test("終売のビールと、閉業したブルワリーのビールには、その印が出る。集めたデータのないものには、読みも出典の枠も出ない", async ({ page }) => {
  await page.goto(`/beers/${SAMPLE_OTHER_STYLE_BEER.id}`);
  await expect(page.getByTestId("availability")).toHaveText("終売");
  await expect(page.getByRole("main")).toContainText("（閉業）");
  await expect(page.getByTestId("alternate-names")).toHaveCount(0);
  await expect(page.getByTestId("sources")).toHaveCount(0);
});

test("一覧のカードには、季節・限定・終売の印だけが出る（定番は出さない）", async ({ page }) => {
  await page.goto("/beers");
  await expect(page.locator(`main a[href="/beers/${SAMPLE_LIGHT_BEER.id}"]`)).toContainText("季節");
  await expect(page.locator(`main a[href="/beers/${SAMPLE_OTHER_STYLE_BEER.id}"]`)).toContainText("終売");
  await expect(page.locator(`main a[href="/beers/${SAMPLE_BEER.id}"]`)).not.toContainText("定番");
});

test("読み（ひらがな）でも、カタカナでも、英語名でも探せる", async ({ page }) => {
  // 名前は「見本のIPA」。「あいぴーえー」で探せるのは、読みがあるから
  for (const keyword of ["あいぴーえー", "アイピーエー", "mihon ipa"]) {
    await page.goto("/beers?q=" + encodeURIComponent(keyword));
    await expect(page.locator(cards), keyword).toHaveText([SAMPLE_BEER.name]);
  }
});

test("詳細に、構造化データ（パンくずと商品。レビューがあれば評価の集計）が出る", async ({ page }) => {
  await page.goto(`/beers/${SAMPLE_BEER.id}`);
  const data = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "{}")));
  expect(data.map((item) => item["@type"]).sort()).toEqual(["BreadcrumbList", "Product"]);
  const product = data.find((item) => item["@type"] === "Product");
  expect(product.brand.name).toBe(SAMPLE_BREWERY.name);
  expect(product.aggregateRating.reviewCount).toBe(SAMPLE_BEER.reviewCount);
  expect(product.aggregateRating.ratingValue).toBe(Number(SAMPLE_BEER.averageRating));
  // 集めたデータの項目：名前の別の書き方と、JAN コード（13 桁）
  expect(product.alternateName).toEqual([SAMPLE_BEER.nameKana, SAMPLE_BEER.nameEn]);
  expect(product.gtin13).toBe(SAMPLE_BEER.janCode);

  await page.goto(`/beers/${SAMPLE_LIGHT_BEER.id}`);
  const light = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "{}")).find((item) => item["@type"] === "Product"));
  expect(light.aggregateRating).toBeUndefined();
  // 読みも JAN コードもないビールには、その項目を出さない
  expect(light.alternateName).toBeUndefined();
  expect(light.gtin13).toBeUndefined();
});

test("横にはみ出さない", async ({ page }) => {
  for (const path of ["/beers", `/beers/${SAMPLE_BEER.id}`, `/beers/style/${SAMPLE_STYLE.id}`]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
