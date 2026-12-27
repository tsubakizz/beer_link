// 会員の機能：お気に入り、レビューを書く・直す・消す、プロフィール。

import { expect, test } from "@playwright/test";
import { login, memberEmail } from "#tests/e2e/helpers.ts";
import { SAMPLE_BEER, SAMPLE_LIGHT_BEER } from "#tests/fixtures/sample-data.ts";

// スマホ幅と PC 幅が同じビールに書くので、順に流す
test.describe.configure({ mode: "serial" });

test("お気に入りに入れると、マイページに出る。もう一度押すと外れる", async ({ page }, testInfo) => {
  const beerPath = `/beers/${SAMPLE_LIGHT_BEER.id}`;
  await login(page, memberEmail(testInfo, "favorite"), beerPath);
  await page.getByRole("button", { name: "お気に入りに追加" }).click();
  await expect(page).toHaveURL(new RegExp(`${beerPath}$`));
  await expect(page.getByRole("button", { name: "お気に入り済み" })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/mypage");
  await expect(page.getByTestId("favorite-count")).toHaveText("1");
  await expect(page.locator(`main a[href="${beerPath}"]`)).toContainText(SAMPLE_LIGHT_BEER.name);

  await page.goto(beerPath);
  await page.getByRole("button", { name: "お気に入り済み" }).click();
  await expect(page.getByRole("button", { name: "お気に入りに追加" })).toHaveAttribute("aria-pressed", "false");
});

test("レビューを書いて、直して、消せる。人のレビューには、編集のボタンが出ない", async ({ page }, testInfo) => {
  const beerPath = `/beers/${SAMPLE_BEER.id}`;
  await login(page, memberEmail(testInfo, "review"), beerPath);
  // 見本のレビュー（人のもの）には、編集がない
  await expect(page.getByRole("link", { name: "編集" })).toHaveCount(0);

  await page.getByRole("link", { name: "レビューを書く" }).click();
  await expect(page).toHaveURL(new RegExp(`${beerPath}/review$`));
  await expect(page).toHaveTitle(`レビューを書く | ${SAMPLE_BEER.name} | Beer Link`);
  await page.getByLabel("星 4 つ").check();
  await page.getByLabel("苦味：2（やや弱め）").check();
  await page.getByLabel("コメント").fill(`画面のテストのレビュー（${testInfo.project.name}）`);
  await page.getByRole("button", { name: "レビューを投稿" }).click();

  await expect(page).toHaveURL(new RegExp(`${beerPath}$`));
  const mine = page.getByTestId("review").filter({ hasText: `画面のテストのレビュー（${testInfo.project.name}）` });
  await expect(mine).toHaveCount(1);
  await expect(mine.getByRole("progressbar", { name: "苦味" })).toHaveAttribute("value", "2");

  // 直す
  await mine.getByRole("link", { name: "編集" }).click();
  await expect(page.getByLabel("星 4 つ")).toBeChecked();
  await expect(page.getByLabel("苦味：2（やや弱め）")).toBeChecked();
  await page.getByLabel("星 2 つ").check();
  await page.getByLabel("コメント").fill(`直したレビュー（${testInfo.project.name}）`);
  await page.getByRole("button", { name: "レビューを更新" }).click();
  await expect(page).toHaveURL(new RegExp(`${beerPath}$`));
  await expect(page.getByTestId("review").filter({ hasText: `直したレビュー（${testInfo.project.name}）` })).toHaveCount(1);

  // マイページに出る。そこから消す
  await page.goto("/mypage");
  await expect(page.getByTestId("review-count")).toHaveText("1");
  const row = page.getByTestId("my-review");
  await expect(row).toContainText(SAMPLE_BEER.name);
  page.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: "削除" }).click();
  await expect(page).toHaveURL(/\/mypage$/);
  await expect(page.getByTestId("review-count")).toHaveText("0");
  await expect(page.getByText("まだレビューがありません")).toBeVisible();
  // 申請していなければ、申請への入り口を出す
  await expect(page.getByText("まだ申請はありません")).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "ビールを追加" })).toHaveAttribute("href", "/submit/beer");
});

test("評価を選ばないレビューと、人のレビューの編集は通らない", async ({ page }, testInfo) => {
  await login(page, memberEmail(testInfo, "guard"), `/beers/${SAMPLE_BEER.id}/review`);
  const response = await page.request.post(`/beers/${SAMPLE_BEER.id}/review`, {
    headers: { Origin: new URL(page.url()).origin },
    multipart: { comment: "評価なし" },
  });
  expect(response.status()).toBe(400);
  expect(await response.text()).toContain("評価を選択してください");
  // 見本のレビュー（番号 1）は、人のもの
  expect((await page.request.get(`/beers/${SAMPLE_BEER.id}/review/1/edit`)).status()).toBe(404);
});

test("プロフィールを更新できる", async ({ page }, testInfo) => {
  await login(page, memberEmail(testInfo, "profile"), "/mypage");
  await page.getByLabel("表示名").fill("テストの会員");
  await page.getByLabel("自己紹介").fill("IPA が好きです。");
  await page.getByRole("button", { name: "プロフィールを更新" }).click();
  await expect(page.getByRole("status")).toHaveText("プロフィールを更新しました");
  await expect(page.getByLabel("表示名")).toHaveValue("テストの会員");
  await expect(page.getByLabel("自己紹介")).toHaveValue("IPA が好きです。");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
});
