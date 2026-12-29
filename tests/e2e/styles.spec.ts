// スタイルの一覧と詳細、共通の枠（ヘッダー・フッター）。データは見本（tests/fixtures/sample-data.ts）。

import { expect, test } from "@playwright/test";
import { SAMPLE_BEER, SAMPLE_SOUR_STYLE, SAMPLE_SOURCE_SHOWN, SAMPLE_STYLE, SAMPLE_STYLE_COUNT } from "#tests/fixtures/sample-data.ts";

test("スタイルの一覧が開き、カードとページ送りが出る", async ({ page }) => {
  const response = await page.goto("/styles");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("ビアスタイル一覧 | Beer Link");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ビアスタイル一覧");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://beer-link.com/styles");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByTestId("total-count")).toHaveText(`全${SAMPLE_STYLE_COUNT}件`);
  await expect(page.locator('main a[href^="/styles/"] h3')).toHaveCount(30);
  await expect(page.getByRole("navigation", { name: "ページ送り" })).toContainText("1-30件を表示");
});

test("カードの帯は、スタイルの色（SRM）で塗られている", async ({ page }) => {
  await page.goto("/styles");
  const band = page.locator('main a[href^="/styles/"] h3').first().locator("..");
  const color = await band.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(color).toMatch(/^rgb\(/);
  expect(color).not.toBe("rgba(0, 0, 0, 0)");
});

test("数値の下限が 0 のスタイルも、幅で出る（「0」とだけ出さない）", async ({ page }) => {
  await page.goto("/styles?q=" + encodeURIComponent(SAMPLE_SOUR_STYLE.name));
  await expect(page.locator(`main a[href="/styles/${SAMPLE_SOUR_STYLE.id}"]`)).toContainText("IBU: 0-10");
  await page.goto(`/styles/${SAMPLE_SOUR_STYLE.id}`);
  await expect(page.getByRole("main")).toContainText("0-10");
});

test("2 ページ目は、タイトルと canonical が変わる", async ({ page }) => {
  await page.goto("/styles");
  await page.getByRole("navigation", { name: "ページ送り" }).getByRole("link", { name: "次のページ" }).click();
  await expect(page).toHaveURL(/\/styles\?page=2$/);
  await expect(page).toHaveTitle("ビアスタイル一覧（2ページ目） | Beer Link");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://beer-link.com/styles?page=2");
});

test("スマホでは、味の欄を畳んでおく。絞り込んでいるときは、開いたまま出す", async ({ page, isMobile }) => {
  await page.goto("/styles");
  if (isMobile) {
    await expect(page.getByTestId("style-ranges")).toBeHidden();
    // 欄より先に、結果のカードが 1 画面目に入る
    const firstCard = page.locator('main a[href^="/styles/"]').first();
    expect((await firstCard.boundingBox())?.y ?? Infinity).toBeLessThan(page.viewportSize()?.height ?? 0);
    await page.getByTestId("style-ranges-toggle").click();
  }
  await expect(page.getByTestId("style-ranges")).toBeVisible();
  await page.goto("/styles?bitterness_min=4");
  await expect(page.getByTestId("style-ranges")).toBeVisible();
});

test("絞り込むと、見出しが変わり、検索に載せない。空の欄は URL に残らない", async ({ page, isMobile }) => {
  await page.goto("/styles");
  await page.getByLabel("キーワード検索").fill("IPA");
  if (isMobile) {
    await page.getByTestId("style-ranges-toggle").click();
  }
  await page.getByLabel("苦味の下限").selectOption("4");
  await page.getByRole("button", { name: "検索" }).click();
  await expect(page).toHaveURL(/\/styles\?q=IPA&bitterness_min=4$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("苦味がやや強め以上・「IPA」を含むのビアスタイル一覧");
  // 別名（見本インディア・ペールエール）ではなく、名前に IPA を含む 1 件
  await expect(page.getByTestId("total-count")).toHaveText("全1件");
  await expect(page.locator('main a[href^="/styles/"] h3')).toHaveText([SAMPLE_STYLE.name]);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.getByText("フィルター適用中")).toBeVisible();
  await expect(page.getByLabel("キーワード検索")).toHaveValue("IPA");
  await expect(page.getByLabel("苦味の下限")).toHaveValue("4");

  await page.getByRole("link", { name: "クリア" }).click();
  await expect(page).toHaveURL(/\/styles$/);
});

test("条件に合うものがなければ、その旨を出す", async ({ page }) => {
  await page.goto("/styles?q=" + encodeURIComponent("どこにもないスタイル"));
  await expect(page.getByText("条件に合うビアスタイルが見つかりませんでした")).toBeVisible();
});

test("ないページ番号は 404", async ({ request }) => {
  const response = await request.get("/styles?page=999");
  expect(response.status()).toBe(404);
});

test("一覧から詳細へ進める。詳細には、概要・スペック・味の特性が出る", async ({ page }) => {
  await page.goto("/styles");
  const card = page.locator('main a[href^="/styles/"]').first();
  const name = (await card.locator("h3").textContent())?.trim() ?? "";
  await card.click();
  await expect(page).toHaveURL(/\/styles\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await expect(page).toHaveTitle(new RegExp(` \\| ビアスタイル \\| Beer Link$`));
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp("^https://beer-link\\.com/styles/\\d+$"));
  await expect(page.getByRole("heading", { name: "スペック" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "味の特性" })).toBeVisible();
  await expect(page.getByTestId("flavor-radar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "このスタイルのビール" })).toBeVisible();
});

test("詳細に、別名・スペック・関連するスタイル・ビールが、文字で出る", async ({ page }) => {
  await page.goto(`/styles/${SAMPLE_STYLE.id}`);
  await expect(page).toHaveTitle(`${SAMPLE_STYLE.name}（${SAMPLE_STYLE.otherName}） | ビアスタイル | Beer Link`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${SAMPLE_STYLE.name}（${SAMPLE_STYLE.otherName}）`);
  const main = page.getByRole("main");
  await expect(main).toContainText("発祥: 見本の国");
  await expect(main).toContainText("5.50-7.50%");
  await expect(main).toContainText("40-70");
  await expect(main).toContainText("7-10°C");
  await expect(page.getByRole("link", { name: "5 (強め)" }).first()).toHaveAttribute("href", "/styles/bitterness-5");
  for (const heading of ["派生元スタイル", "派生スタイル", "類似スタイル"]) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  await expect(page.locator(`main a[href="/beers/${SAMPLE_BEER.id}"]`)).toContainText(SAMPLE_BEER.name);
  await expect(page.locator(`main a[href="/beers/${SAMPLE_BEER.id}"]`)).toContainText("ABV: 6.50%");
});

test("解説のあるスタイルには、ひとこと・特徴・違い・銘柄・料理・質問・分類・出典が出る", async ({ page }) => {
  await page.goto(`/styles/${SAMPLE_STYLE.id}`);
  await expect(page.getByTestId("style-summary")).toHaveText(SAMPLE_STYLE.summary);
  await expect(page.getByTestId("color-band")).toBeVisible();
  for (const text of ["金色から銅色。", "柑橘のような香り。", "しっかりした苦味。", "中くらいの軽さ。"]) {
    await expect(page.getByTestId("style-traits")).toContainText(text);
  }
  await expect(page.getByRole("main")).toContainText("見本のホップを、たっぷり使います。");
  // 違いは、公開のスタイルの分だけ。相手のページへ進める。数字の幅も並ぶ
  const comparisons = page.getByTestId("style-comparisons");
  await expect(comparisons.getByRole("link", { name: SAMPLE_SOUR_STYLE.name }).first()).toHaveAttribute("href", `/styles/${SAMPLE_SOUR_STYLE.id}`);
  await expect(comparisons).toContainText("見本ランビックは、苦味がなく、酸味が強い。");
  await expect(comparisons).not.toContainText("出ないはずの文。");
  await expect(page.getByTestId("style-examples")).toContainText("見本の定番IPA");
  await expect(page.getByTestId("style-examples")).toContainText("見本の海外醸造所");
  await expect(page.getByTestId("style-pairing")).toContainText("見本の揚げもの。");
  await expect(page.getByTestId("style-pairing")).toContainText("見本のグラス。");
  await expect(page.getByTestId("style-faqs")).toContainText(SAMPLE_STYLE.question);
  await expect(page.getByTestId("style-classifications")).toContainText("21A");
  await expect(page.getByRole("main").getByRole("link", { name: SAMPLE_SOURCE_SHOWN.text })).toBeVisible();
  await expect(page.getByRole("main")).toContainText(SAMPLE_SOURCE_SHOWN.verified);
});

test("解説のないスタイルには、解説の節を出さない", async ({ page }) => {
  await page.goto(`/styles/${SAMPLE_SOUR_STYLE.id}`);
  for (const id of ["style-summary", "style-traits", "style-comparisons", "style-examples", "style-pairing", "style-faqs", "style-classifications"]) {
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
});

test("ビールのないスタイルには、まだないことを出す。0（ない）の味には、リンクを付けない", async ({ page }) => {
  await page.goto(`/styles/${SAMPLE_SOUR_STYLE.id}`);
  // ビールがなければ、空の枠を出さずに、追加への導線を出す（ログインしていなければ、ログインの窓を開くボタン）
  await page.getByTestId("no-style-beers").getByRole("button", { name: "ビールを追加" }).click();
  await expect(page.getByRole("dialog", { name: "ログインが必要です" })).toBeVisible();
  await page.getByRole("button", { name: "キャンセル" }).click();
  await expect(page.getByRole("link", { name: "5 (強め)" })).toHaveCount(2);
  await expect(page.locator('main a[href^="/styles/bitterness-"]')).toHaveCount(0);
});

test("詳細に、構造化データ（パンくずと記事）が出る。質問があれば、質問の分も出る", async ({ page }) => {
  const typesOf = () =>
    page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "{}")["@type"]));
  await page.goto(`/styles/${SAMPLE_STYLE.id}`);
  expect((await typesOf()).sort()).toEqual(["Article", "BreadcrumbList", "FAQPage"]);
  await page.goto(`/styles/${SAMPLE_SOUR_STYLE.id}`);
  expect((await typesOf()).sort()).toEqual(["Article", "BreadcrumbList"]);
});

test("味の特性のリンク（/styles/bitterness-3 の形）は、絞り込みの一覧へ進む", async ({ page }) => {
  await page.goto("/styles/sourness-5");
  await expect(page).toHaveURL(/\/styles\?sourness_min=5&sourness_max=5$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("酸味が強めのビアスタイル一覧");
  await expect(page.locator('main a[href^="/styles/"] h3')).toHaveText([SAMPLE_SOUR_STYLE.name]);
});

test("ないスタイルは 404", async ({ page }) => {
  const response = await page.goto("/styles/999999");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ページが見つかりません");
  const other = await page.request.get("/styles/abc");
  expect(other.status()).toBe(404);
});

test("ヘッダーのメニューで、いまいる所が分かる。スマホでは、ボタンで開く", async ({ page, isMobile }) => {
  await page.goto("/styles");
  if (isMobile) {
    const menu = page.locator("#mobile-menu");
    await expect(menu).toBeHidden();
    await page.getByRole("button", { name: "メニューを開く" }).click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("link", { name: "スタイル" })).toHaveAttribute("aria-current", "page");
  } else {
    const link = page.getByRole("navigation", { name: "メインメニュー" }).getByRole("link", { name: "スタイル" });
    await expect(link).toHaveAttribute("aria-current", "page");
  }
  await expect(page.getByRole("contentinfo")).toContainText("お酒は20歳になってから。");
});

test("横にはみ出さない", async ({ page }) => {
  for (const path of ["/styles", `/styles/${SAMPLE_STYLE.id}`]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
