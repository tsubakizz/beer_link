// 土台がつながっているか：開発サーバー（workerd）の上で、ページが描け、D1・R2・スタイルが届いている。
// スマホと PC の幅で流す（playwright.config.ts）。

import { expect, test } from "@playwright/test";

test("スタイル（Tailwind・旧版の色・DaisyUI）が当たっている", async ({ page }) => {
  await page.goto("/");
  // 旧版の背景色（global.css の --background）
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 253, 247)");
  // Tailwind のクラス（amber-600）と、DaisyUI のボタン
  const button = page.getByRole("link", { name: "ビール一覧を見る" });
  // 並べる枠（flex）の中にあるので、inline-flex は flex として読める
  await expect(button).toHaveCSS("display", /flex$/);
  const color = await button.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(color).not.toBe("rgba(0, 0, 0, 0)");
});

test("端末がダークモードでも、明るいテーマのまま（部品だけが暗くならない）", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 253, 247)");
  const theme = await page.evaluate(() => {
    // DaisyUI の「部品の地の色」を、実際の色にして読む
    const probe = document.createElement("div");
    probe.style.backgroundColor = "var(--color-base-100)";
    document.body.appendChild(probe);
    const base = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { colorScheme: getComputedStyle(document.documentElement).colorScheme, base };
  });
  expect(theme.colorScheme).toBe("light");
  // 白（旧版の明るいテーマの地の色）。暗いテーマだと、黒に近い色になる
  expect(["rgb(255, 255, 255)", "lab(100 0 0)", "oklch(1 0 0)"]).toContain(theme.base);
});

test("書体は、本文が端末のもの、見出しが自分のサイトから配るもの。外の配信は使わず、使う字の分だけ読み込む", async ({ page, baseURL }) => {
  const fonts: Array<{ url: string; bytes: number }> = [];
  page.on("response", async (response) => {
    if (response.request().resourceType() === "font") {
      fonts.push({ url: response.url(), bytes: (await response.body()).length });
    }
  });
  await page.goto("/breweries", { waitUntil: "networkidle" });
  const familyOf = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => getComputedStyle(element).fontFamily);
  expect(await familyOf("body")).toMatch(/^"Hiragino Sans"/);
  for (const selector of ["h1", "main h3", "main .btn"]) {
    expect(await familyOf(selector), selector).toMatch(/^"Bricolage Grotesque Variable", "LINE Seed JP"/);
  }
  expect(await familyOf('[data-testid="brewery-label-name"]')).toMatch(/^"Dela Gothic One"/);
  // 名前を書いただけでなく、実際に読み込めている
  const loaded = await page.evaluate(() => [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family.replaceAll('"', "")));
  for (const family of ["Bricolage Grotesque Variable", "LINE Seed JP", "Dela Gothic One"]) {
    expect(loaded).toContain(family);
  }
  for (const { url } of fonts) {
    expect(new URL(url).origin).toBe(new URL(baseURL ?? "").origin);
  }
  // 日本語の書体をまるごと（1 つ 1.5MB 前後）読み込んでいない
  expect(fonts.reduce((sum, { bytes }) => sum + bytes, 0)).toBeLessThan(900_000);
});

test("本文だけのページでは、ラベルの書体（Dela Gothic One）を読み込まない", async ({ page }) => {
  await page.goto("/terms", { waitUntil: "networkidle" });
  const families = await page.evaluate(() => [...document.fonts].map((font) => font.family.replaceAll('"', "")));
  expect(families).toContain("LINE Seed JP");
  expect(families).not.toContain("Dela Gothic One");
});

test("SNS で共有したときの画像は、サイトの画像。手元では、計測のタグ（GTM）を読み込まない", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", "https://beer-link.com/og-image.png");
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", "1200");
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute("content", "630");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  const image = await request.get("/og-image.png");
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");
  // 本番だけで読み込む（src/lib/site.ts の gtmIdFor）
  expect(await page.content()).not.toContain("googletagmanager");
});

test("/healthz が、D1 と R2 につながっていると返す", async ({ request }) => {
  const response = await request.get("/healthz");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ stage: "local", db: "ok", media: "ok" });
});

test("管理画面は、手元では Access なしで開き、どこにも残さない", async ({ page }) => {
  const response = await page.goto("/admin");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["cache-control"]).toBe("no-store");
  expect(response?.headers()["x-robots-tag"]).toBe("noindex");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ダッシュボード");
  await expect(page.getByTestId("admin-user")).toHaveText("local@localhost");
});

test("バケットにない画像は、本番の公開用のドメインへ転送する", async ({ request }) => {
  const response = await request.get("/media/beers/not-in-bucket.webp", { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers().location).toBe("https://r2.beer-link.com/beers/not-in-bucket.webp");
});

test("ないページは 404", async ({ request }) => {
  const response = await request.get("/no-such-page");
  expect(response.status()).toBe(404);
});
