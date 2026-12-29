// ブルワリーの一覧・都道府県ごとの一覧・詳細。データは見本（tests/fixtures/sample-data.ts）。

import { expect, test } from "@playwright/test";
import {
  SAMPLE_BEER,
  SAMPLE_BREWERY,
  SAMPLE_BREWERY_COUNT,
  SAMPLE_BREWERY_SNS,
  SAMPLE_CLOSED_BREWERY,
  SAMPLE_SHOP_BREWERY,
  SAMPLE_SOURCE,
  SAMPLE_SOURCE_SHOWN,
} from "#tests/fixtures/sample-data.ts";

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

test("ロゴのないブルワリーには、名前を組んだラベルが出る。文字は、ラベルからはみ出さない", async ({ page }) => {
  for (const path of ["/breweries", `/breweries/${SAMPLE_BREWERY.id}`]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const labels = page.getByTestId("brewery-placeholder");
    await expect(labels.first()).toBeVisible();
    // 見出しと同じ名前なので、読み上げからは外す
    await expect(labels.first()).toHaveAttribute("aria-hidden", "true");
    const spill = await labels.evaluateAll((elements) =>
      elements.flatMap((element) => {
        const box = element.getBoundingClientRect();
        return [...element.querySelectorAll("span")]
          .map((span) => ({ text: span.textContent, rect: span.getBoundingClientRect() }))
          .filter(({ rect }) => rect.right > box.right || rect.bottom > box.bottom)
          .map(({ text }) => text);
      }),
    );
    expect(spill, path).toEqual([]);
  }
  await expect(page.getByTestId("brewery-label-name").locator("span")).toHaveText(["見本", "ブルワリー"]);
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

test("短い紹介文しかないブルワリーでも、詳細に紹介が出る", async ({ page }) => {
  await page.goto(`/breweries/${SAMPLE_SHOP_BREWERY.id}`);
  await expect(page.getByRole("main")).toContainText("公式ショップのある、見本の醸造所。");
});

test("公式ショップがあれば、購入の枠に出る。ビールがなければ、まだないことを出す", async ({ page }) => {
  await page.goto(`/breweries/${SAMPLE_SHOP_BREWERY.id}`);
  const shops = page.getByTestId("shop-links");
  await expect(shops.getByRole("heading", { name: "このブルワリーのビールを購入" })).toBeVisible();
  await expect(shops.getByRole("link")).toHaveText(["公式ショップ", "Amazon"]);
  // アフィリエイトの形でないリンクには、「PR」も、広告の注意書きも出ない
  await expect(shops.getByTestId("shop-pr")).toHaveCount(0);
  await expect(shops.getByTestId("shop-ad-note")).toHaveCount(0);
  await expect(shops.getByRole("link", { name: "公式ショップ" })).toHaveAttribute("href", "https://shop-brewery.example.com/shop");
  await expect(page.getByTestId("no-brewery-beers")).toContainText("このブルワリーのビールはまだ登録されていません");
  await expect(page.getByTestId("no-brewery-beers").getByRole("button", { name: "ビールを追加" })).toBeVisible();
  await expect(page.getByTestId("beer-count")).toHaveCount(0);
});

test("集めたデータの項目（読み・英語名・創業の年・公式の SNS・出典と確かめた日）が、詳細に出る", async ({ page }) => {
  await page.goto(`/breweries/${SAMPLE_BREWERY.id}`);
  await expect(page.getByTestId("alternate-names")).toHaveText(`${SAMPLE_BREWERY.nameKana} ／ ${SAMPLE_BREWERY.nameEn}`);
  const main = page.getByRole("main");
  await expect(main.getByText("創業:")).toBeVisible();
  await expect(main).toContainText(`${SAMPLE_BREWERY.foundedYear}年`);
  const sns = page.getByTestId("sns-links");
  await expect(sns.getByRole("link")).toHaveText(["X", "Instagram"]);
  await expect(sns.getByRole("link", { name: "X", exact: true })).toHaveAttribute("href", SAMPLE_BREWERY_SNS.x);
  await expect(sns.getByRole("link", { name: "Instagram" })).toHaveAttribute("rel", "noopener noreferrer");
  // 営業中のブルワリーには、営業の印を出さない
  await expect(page.getByTestId("operating-status")).toHaveCount(0);

  const sources = page.getByTestId("sources");
  await expect(sources.getByRole("heading", { name: "この情報の出典" })).toBeVisible();
  const source = sources.getByRole("link", { name: SAMPLE_SOURCE_SHOWN.text });
  await expect(source).toHaveAttribute("href", SAMPLE_SOURCE.url);
  await expect(source).toHaveAttribute("rel", "noopener noreferrer");
  await expect(sources).toContainText(SAMPLE_SOURCE.note);
  await expect(sources).toContainText(`${SAMPLE_SOURCE_SHOWN.fetched}に確認`);
  await expect(sources).toContainText(`最終確認日：${SAMPLE_SOURCE_SHOWN.verified}`);
  await expect(sources.getByRole("link", { name: "お問い合わせ" })).toHaveAttribute("href", "/contact");
});

test("閉業したブルワリーは、一覧と詳細に「閉業」の印が出る。集めたデータのないものには、読みも出典の枠も出ない", async ({ page }) => {
  await page.goto("/breweries");
  await expect(page.locator(`main a[href="/breweries/${SAMPLE_CLOSED_BREWERY.id}"]`)).toContainText("閉業");
  await expect(page.locator(`main a[href="/breweries/${SAMPLE_BREWERY.id}"]`)).not.toContainText("閉業");

  await page.goto(`/breweries/${SAMPLE_CLOSED_BREWERY.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(SAMPLE_CLOSED_BREWERY.name);
  const status = page.getByTestId("operating-status");
  await expect(status).toContainText("閉業");
  await expect(status).toContainText("このブルワリーは、営業を終えています。");
  await expect(page.getByTestId("alternate-names")).toHaveCount(0);
  await expect(page.getByTestId("sns-links")).toHaveCount(0);
  await expect(page.getByTestId("sources")).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText("創業:");
});

test("読み（ひらがな）でも、カタカナでも、英語名でも探せる", async ({ page }) => {
  // 名前は「見本ブルワリー」。漢字の所をかなで探せるのは、読みがあるから
  for (const keyword of ["みほんぶる", "ミホンブル", "mihon brew"]) {
    await page.goto("/breweries?q=" + encodeURIComponent(keyword));
    await expect(page.locator(cards), keyword).toHaveText([SAMPLE_BREWERY.name]);
  }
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
  // 集めたデータの項目：名前の別の書き方、創業の年、このブルワリー自身のほかの場所（公式サイトと公式の SNS）
  expect(brewery.alternateName).toEqual([SAMPLE_BREWERY.nameKana, SAMPLE_BREWERY.nameEn]);
  expect(brewery.foundingDate).toBe(String(SAMPLE_BREWERY.foundedYear));
  expect(brewery.sameAs).toEqual(["https://brewery.example.com/", SAMPLE_BREWERY_SNS.x, SAMPLE_BREWERY_SNS.instagram]);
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
