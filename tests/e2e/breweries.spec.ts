// ブルワリーの一覧・都道府県ごとの一覧・詳細。データは見本（tests/fixtures/sample-data.ts）。

import { expect, test } from "@playwright/test";
import { SAMPLE_BEER, SAMPLE_BREWERY, SAMPLE_BREWERY_COUNT, SAMPLE_SHOP_BREWERY } from "#tests/fixtures/sample-data.ts";

const cards = 'main a[href^="/breweries/"] h3';

test("ブルワリーの一覧が開き、公開のものだけが並ぶ", async ({ page }) => {
  const response = await page.goto("/breweries");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("ブルワリー一覧 | Beer Link");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ブルワリー一覧");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://beer-link.com/breweries");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByTestId("total-count")).toHaveText(`全${SAMPLE_BREWERY_COUNT}件`);
  await expect(page.locator(cards)).toHaveCount(SAMPLE_BREWERY_COUNT);
  await expect(page.getByRole("main")).not.toContainText("申請中");
  const card = page.locator(`main a[href="/breweries/${SAMPLE_BREWERY.id}"]`);
  await expect(card).toContainText(SAMPLE_BREWERY.prefectureName);
  await expect(card).toContainText(`${SAMPLE_BREWERY.beerCount} ビール`);
});

test("都道府県を選ぶと、都道府県ごとの一覧へ進む（検索に載せるページ）", async ({ page }) => {
  await page.goto("/breweries");
  // 選択肢は、ブルワリーのある都道府県だけ
  await expect(page.getByLabel("都道府県").locator("option")).toHaveText(["すべての都道府県", "北海道", "東京都"]);
  await page.getByLabel("都道府県").selectOption({ label: SAMPLE_BREWERY.prefectureName });
  await expect(page).toHaveURL(new RegExp(`/breweries/prefecture/${SAMPLE_BREWERY.prefectureId}$`));
  await expect(page).toHaveTitle(`${SAMPLE_BREWERY.prefectureName}のブルワリー一覧 | Beer Link`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${SAMPLE_BREWERY.prefectureName}のブルワリー一覧`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `https://beer-link.com/breweries/prefecture/${SAMPLE_BREWERY.prefectureId}`,
  );
  await expect(page.getByText("都道府県で絞り込み中")).toBeVisible();
  await expect(page.locator(cards)).toHaveText([SAMPLE_BREWERY.name]);
  await expect(page.getByRole("link", { name: `${SAMPLE_BREWERY.prefectureName}のビール一覧 →` })).toHaveAttribute(
    "href",
    `/beers/prefecture/${SAMPLE_BREWERY.prefectureId}`,
  );

  await page.getByRole("link", { name: "フィルターをクリア" }).click();
  await expect(page).toHaveURL(/\/breweries$/);
});

test("キーワードで絞り込むと、検索に載せない。空の欄は URL に残らない", async ({ page }) => {
  await page.goto("/breweries");
  await page.getByLabel("キーワード検索").fill("ショップ");
  await page.getByRole("button", { name: "検索" }).click();
  await expect(page).toHaveURL(/\/breweries\?q=[^&]+$/);
  await expect(page.locator(cards)).toHaveText([SAMPLE_SHOP_BREWERY.name]);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.getByText("フィルター適用中")).toBeVisible();
  await expect(page.getByLabel("キーワード検索")).toHaveValue("ショップ");
});

test("条件に合うものがなければ、その旨を出す", async ({ page }) => {
  await page.goto("/breweries?q=" + encodeURIComponent("どこにもない醸造所"));
  await expect(page.getByText("条件に合うブルワリーが見つかりませんでした")).toBeVisible();
});

test("ブルワリーのない都道府県、ない都道府県、ないページ番号は 404", async ({ request }) => {
  for (const path of ["/breweries/prefecture/47", "/breweries/prefecture/99", "/breweries/prefecture/abc", "/breweries?page=99"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test("詳細に、紹介・所在地・Web サイト・製造ビールが出る。Web サイトだけなら、購入の枠は出ない", async ({ page }) => {
  await page.goto("/breweries");
  await page.locator(`main a[href="/breweries/${SAMPLE_BREWERY.id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/breweries/${SAMPLE_BREWERY.id}$`));
  await expect(page).toHaveTitle(`${SAMPLE_BREWERY.name} | ブルワリー | Beer Link`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(SAMPLE_BREWERY.name);
  const main = page.getByRole("main");
  await expect(main).toContainText(`${SAMPLE_BREWERY.prefectureName}見本区見本町1-2-3`);
  await expect(page.getByRole("link", { name: "https://brewery.example.com" })).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByTestId("beer-count")).toHaveText(`${SAMPLE_BREWERY.beerCount} ビール`);
  await expect(page.getByRole("heading", { name: "製造ビール" })).toBeVisible();
  await expect(page.locator(`main a[href="/beers/${SAMPLE_BEER.id}"]`)).toContainText(SAMPLE_BEER.name);
  await expect(page.getByRole("link", { name: "すべて見る →" })).toHaveAttribute("href", `/beers/brewery/${SAMPLE_BREWERY.id}`);
  await expect(page.getByTestId("shop-links")).toHaveCount(0);
});

test("公式ショップがあれば、購入の枠に出る。ビールがなければ、まだないことを出す", async ({ page }) => {
  await page.goto(`/breweries/${SAMPLE_SHOP_BREWERY.id}`);
  const shops = page.getByTestId("shop-links");
  await expect(shops.getByRole("heading", { name: "このブルワリーのビールを購入" })).toBeVisible();
  await expect(shops.getByRole("link")).toHaveText(["公式ショップ", "Amazon"]);
  await expect(shops.getByRole("link", { name: "公式ショップ" })).toHaveAttribute("href", "https://shop-brewery.example.com/shop");
  await expect(page.getByText("このブルワリーのビールはまだ登録されていません")).toBeVisible();
});

test("詳細に、構造化データ（パンくずとブルワリー）が出る", async ({ page }) => {
  await page.goto(`/breweries/${SAMPLE_BREWERY.id}`);
  const data = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "{}")));
  expect(data.map((item) => item["@type"]).sort()).toEqual(["BreadcrumbList", "Brewery"]);
  const brewery = data.find((item) => item["@type"] === "Brewery");
  expect(brewery.address.addressRegion).toBe(SAMPLE_BREWERY.prefectureName);
  expect(brewery.url).toBe(`https://beer-link.com/breweries/${SAMPLE_BREWERY.id}`);
});

test("ない・公開でないブルワリーは 404", async ({ request }) => {
  for (const path of ["/breweries/999999", "/breweries/4", "/breweries/abc"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test("横にはみ出さない", async ({ page }) => {
  for (const path of ["/breweries", `/breweries/${SAMPLE_BREWERY.id}`, `/breweries/prefecture/${SAMPLE_BREWERY.prefectureId}`]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
