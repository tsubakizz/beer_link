// トップ、ガイド、サイトについて・利用規約・プライバシーポリシー、お問い合わせ、sitemap.xml、robots.txt。

import { expect, test } from "@playwright/test";
import { SAMPLE_BEER, SAMPLE_BREWERY, SAMPLE_STYLE } from "#tests/fixtures/sample-data.ts";

test("トップが開き、検索に載る。構造化データ（サイト）が出る", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Beer Link - 知って繋がる、ビールの楽しさ");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Beer Link");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://beer-link.com/");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByText("知って繋がる、ビールの楽しさ").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Beer Linkでできること" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ガイドを見る" })).toHaveAttribute("href", "/guides");
  await expect(page.getByRole("link", { name: "無料で登録する" })).toHaveAttribute("href", "/register");
  const types = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "{}")["@type"]));
  expect(types).toEqual(["WebSite"]);
});

test("トップに、実際の中身（登録数・新しいビール・スタイル・レビュー・都道府県）が出る。泡は、本文の後ろに出さない", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("home-stats")).toContainText("ビール");
  // 画像のないビールは、グラスの絵で出る
  const beers = page.getByTestId("home-new-beers");
  await expect(beers.locator('a[href^="/beers/"]').first()).toBeVisible();
  await expect(beers.getByTestId("beer-glass").first()).toBeVisible();
  await expect(page.getByTestId("home-styles").locator('a[href^="/beers/style/"]').first()).toBeVisible();
  await expect(page.getByTestId("home-reviews").getByTestId("star-rating").first()).toBeVisible();
  await expect(page.getByTestId("home-prefectures").locator('a[href^="/breweries/prefecture/"]').first()).toBeVisible();
  // 後ろの泡は、いちばん下の帯の中だけ（画面に貼り付いていない）
  await expect(page.getByTestId("background-bubbles")).toHaveCount(1);
  await expect(page.getByTestId("background-bubbles")).toHaveCSS("position", "absolute");
  await page.goto("/beers");
  await expect(page.getByTestId("background-bubbles")).toHaveCount(0);
});

test("文章のページが、それぞれの見出しと title で開く", async ({ page }) => {
  const pages = [
    { path: "/guides", title: "ビール入門ガイド | Beer Link", heading: "ビール入門ガイド" },
    { path: "/guides/beginners", title: "ビール入門 - 基礎知識を学ぼう | Beer Link", heading: /ビール入門/ },
    { path: "/guides/tasting", title: "テイスティングガイド - ビールの味わい方 | Beer Link", heading: /テイスティング/ },
    { path: "/about", title: "サイトについて | Beer Link", heading: /について/ },
    { path: "/terms", title: "利用規約 | Beer Link", heading: "利用規約" },
    { path: "/privacy", title: "プライバシーポリシー | Beer Link", heading: "プライバシーポリシー" },
  ];
  for (const { path, title, heading } of pages) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://beer-link.com${path}`);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("ガイドの入り口から、3 つのガイドへ進める", async ({ page }) => {
  await page.goto("/guides");
  const hrefs = await page.locator("main a:has(h2)").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(hrefs).toEqual(["/guides/beginners", "/guides/tasting", "/styles"]);
});

test("プライバシーポリシーの外部サービスの表は、いまの構成（Supabase を使っていない）", async ({ page }) => {
  await page.goto("/privacy");
  const main = page.getByRole("main");
  await expect(main).not.toContainText("Supabase");
  await expect(main).toContainText("Cloudflare");
  await expect(main).toContainText("Resend");
});

test("お問い合わせを送ると、送信完了のページへ進む", async ({ page }) => {
  await page.goto("/contact");
  await expect(page).toHaveTitle("お問い合わせ | Beer Link");
  await page.getByLabel("お名前 *").fill("見本 太郎");
  await page.getByLabel("メールアドレス *").fill("sample-contact@example.com");
  await page.getByLabel("件名 *").fill("見本の件名");
  await page.getByLabel("お問い合わせ内容 *").fill("見本のお問い合わせです。");
  await page.getByRole("button", { name: "送信する" }).click();
  await expect(page).toHaveURL(/\/contact\/complete$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("送信完了");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
});

test("入力に不備があれば、理由を出して、入力を残す", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("お名前 *").fill("見本 太郎");
  await page.getByLabel("メールアドレス *").fill("sample-contact@example.com");
  await page.getByLabel("件名 *").fill("   ");
  await page.getByLabel("お問い合わせ内容 *").fill("見本のお問い合わせです。");
  await page.getByRole("button", { name: "送信する" }).click();
  await expect(page.getByRole("alert")).toHaveText("件名を入力してください");
  await expect(page.getByLabel("お名前 *")).toHaveValue("見本 太郎");
  await expect(page.getByLabel("お問い合わせ内容 *")).toHaveValue("見本のお問い合わせです。");
});

test("別のサイトからのフォームの送信は断る", async ({ request }) => {
  const response = await request.post("/contact", {
    headers: { Origin: "https://evil.example.com" },
    form: { name: "a", email: "a@example.com", subject: "a", message: "a" },
  });
  expect(response.status()).toBe(403);
});

test("sitemap.xml に、公開のページが載る。申請中のものは載らない", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/xml");
  const xml = await response.text();
  for (const path of [
    "/",
    "/guides/tasting",
    `/styles/${SAMPLE_STYLE.id}`,
    `/breweries/${SAMPLE_BREWERY.id}`,
    `/beers/${SAMPLE_BEER.id}`,
    `/beers/style/${SAMPLE_STYLE.id}`,
    `/breweries/prefecture/${SAMPLE_BREWERY.prefectureId}`,
    "/beers/bitterness/strong",
  ]) {
    expect(xml, path).toContain(`<loc>https://beer-link.com${path}</loc>`);
  }
  for (const path of ["/beers/4", "/beers/5", "/breweries/4", "/styles/100", "/beers/style/100", "/admin", "/contact/complete"]) {
    expect(xml, path).not.toContain(`<loc>https://beer-link.com${path}</loc>`);
  }
});

test("robots.txt は、手元では全部を閉じる", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe("User-agent: *\nDisallow: /\n");
});
