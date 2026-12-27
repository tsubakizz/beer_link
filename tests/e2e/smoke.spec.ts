// 土台がつながっているか：開発サーバー（workerd）の上で、ページが描け、D1・R2・スタイルが届いている。
// スマホと PC の幅で流す（playwright.config.ts）。

import { expect, test } from "@playwright/test";

test("トップが開き、D1 から読んだ都道府県の数が出る", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Beer Link - 知って繋がる、ビールの楽しさ");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Beer Link");
  await expect(page.getByTestId("stage")).toHaveText("local");
  await expect(page.getByTestId("prefecture-count")).toHaveText("47");
});

test("土台のページは、検索に載せない", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
});

test("スタイル（Tailwind・旧版の色・DaisyUI）が当たっている", async ({ page }) => {
  await page.goto("/");
  // 旧版の背景色（global.css の --background）
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 253, 247)");
  // Tailwind のクラスと、旧版の金色（--color-gold-700）
  await expect(page.getByText("知って繋がる、ビールの楽しさ")).toHaveCSS("color", "rgb(161, 98, 7)");
  // DaisyUI のボタン
  await expect(page.getByRole("link", { name: /つながりを確かめる/ })).toHaveCSS("display", "inline-flex");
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("管理画面");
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
