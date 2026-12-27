// 申請（ビール・ブルワリー・スタイルの追加）。申請中として入り、公開のページには出ない。

import { expect, test } from "@playwright/test";
import { login, memberEmail } from "#tests/e2e/helpers.ts";
import { SAMPLE_BEER, SAMPLE_BEER_COUNT, SAMPLE_BREWERY, SAMPLE_BREWERY_COUNT, SAMPLE_STYLE } from "#tests/fixtures/sample-data.ts";

test("申請のページは、ログインしていなければ、ログインの画面へ進む。一覧のボタンからは、ログインのあとに申請へ進める", async ({ page }, testInfo) => {
  for (const kind of ["beer", "brewery", "style"]) {
    await page.goto(`/submit/${kind}`);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Fsubmit%2F${kind}$`));
  }
  await page.goto("/beers");
  await page.getByRole("button", { name: "+ ビールを追加" }).click();
  await page.getByRole("dialog", { name: "ログインが必要です" }).getByRole("link", { name: "ログイン" }).click();
  await page.getByLabel("メールアドレス").fill(memberEmail(testInfo, "submit-entry"));
  await page.getByRole("button", { name: "コードを送る" }).click();
  await page.getByLabel("コード").fill("000000");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/submit\/beer$/);
  await expect(page.getByRole("heading", { level: 1, name: "ビール追加" })).toBeVisible();
  await expect(page).toHaveTitle("ビール追加 | Beer Link");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  // ログインしていれば、一覧のボタンは、ふつうのリンクになる
  await page.goto("/beers");
  await expect(page.getByRole("link", { name: "+ ビールを追加" })).toHaveAttribute("href", "/submit/beer");
});

test("ブルワリーとスタイルを申請すると、自分のビールの申請で選べる。公開のページには、まだ出ない", async ({ page }, testInfo) => {
  const suffix = testInfo.project.name;
  const breweryName = `テストの醸造所 ${suffix}`;
  const styleName = `テストのスタイル ${suffix}`;
  const beerName = `テストのビール ${suffix}`;
  await login(page, memberEmail(testInfo, "submit"), "/submit/brewery");

  // ブルワリー
  await page.getByLabel("ブルワリー名 *").fill(breweryName);
  await page.getByRole("button", { name: "追加する" }).click();
  await expect(page).toHaveURL(/\/submit\/brewery\?done=1$/);
  await expect(page.getByRole("heading", { name: "ブルワリーの追加を受け付けました" })).toBeVisible();

  // スタイル
  await page.goto("/submit/style");
  await page.getByLabel("スタイル名 *").fill(styleName);
  await page.getByRole("button", { name: "追加する" }).click();
  await expect(page.getByRole("heading", { name: "スタイルの追加を受け付けました" })).toBeVisible();
  await page.getByRole("link", { name: "ビールを追加" }).click();

  // ビール：申請したばかりのブルワリーとスタイルを選べる
  await expect(page).toHaveURL(/\/submit\/beer$/);
  await page.getByLabel("ビール名 *").fill(beerName);
  await page.getByLabel("ブルワリー *").selectOption({ label: `${breweryName}（申請中）` });
  await page.getByLabel("ビアスタイル（任意）").selectOption({ label: `${styleName}（申請中）` });
  await page.getByRole("button", { name: "追加する" }).click();
  await expect(page).toHaveURL(/\/submit\/beer\?done=1$/);
  await expect(page.getByRole("heading", { name: "ビールの追加を受け付けました" })).toBeVisible();
  await expect(page.getByText("内容を確認したあと、ビール一覧に掲載されます。")).toBeVisible();

  // 公開のページには出ない
  await page.getByRole("link", { name: "ビール一覧へ" }).click();
  await expect(page.getByTestId("total-count")).toHaveText(`全${SAMPLE_BEER_COUNT}件`);
  await expect(page.getByText(beerName)).toHaveCount(0);
  await page.goto("/breweries");
  await expect(page.getByTestId("total-count")).toHaveText(`全${SAMPLE_BREWERY_COUNT}件`);
  await page.goto(`/styles?q=${encodeURIComponent(styleName)}`);
  await expect(page.getByText("条件に合うビアスタイルが見つかりませんでした")).toBeVisible();

  // 同じ名前は、もう申請できない（入力は残る）
  await page.goto("/submit/brewery");
  await page.getByLabel("ブルワリー名 *").fill(breweryName);
  await page.getByRole("button", { name: "追加する" }).click();
  await expect(page.getByRole("alert")).toHaveText("同じ名前のブルワリーが既に登録（または申請）されています");
  await expect(page.getByLabel("ブルワリー名 *")).toHaveValue(breweryName);
});

test("ほかの会員が申請中のブルワリーは、選択肢に出ない。公開のものと同じ名前のビールは、申請できない", async ({ page }, testInfo) => {
  await login(page, memberEmail(testInfo, "submit-other"), "/submit/beer");
  const brewery = page.getByLabel("ブルワリー *");
  await expect(brewery.locator("option", { hasText: "（申請中）" })).toHaveCount(0);
  await expect(brewery.locator("option", { hasText: SAMPLE_BREWERY.name })).toHaveCount(1);
  // 見本の、申請中のブルワリー（見本ペンディング醸造）も出ない
  await expect(brewery.locator("option")).toHaveCount(SAMPLE_BREWERY_COUNT + 1);

  await page.getByLabel("ビール名 *").fill(SAMPLE_BEER.name);
  await brewery.selectOption({ label: SAMPLE_BREWERY.name });
  await page.getByLabel("ビアスタイル（任意）").selectOption({ label: SAMPLE_STYLE.name });
  await page.getByRole("button", { name: "追加する" }).click();
  await expect(page.getByRole("alert")).toHaveText("このブルワリーには、同じ名前のビールが既に登録（または申請）されています");
  // 入力は残る
  await expect(page.getByLabel("ビール名 *")).toHaveValue(SAMPLE_BEER.name);
  await expect(brewery).toHaveValue(String(SAMPLE_BREWERY.id));
});

test("「その他」のスタイルを選んだときだけ、スタイル名の欄が出る", async ({ page }, testInfo) => {
  await login(page, memberEmail(testInfo, "submit-style"), "/submit/beer");
  const custom = page.getByLabel("「その他」のスタイル名（任意）");
  await expect(custom).toBeHidden();
  await page.getByLabel("ビアスタイル（任意）").selectOption({ label: "その他" });
  await expect(custom).toBeVisible();
  await page.getByLabel("ビアスタイル（任意）").selectOption({ label: SAMPLE_STYLE.name });
  await expect(custom).toBeHidden();
});
