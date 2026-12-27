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
