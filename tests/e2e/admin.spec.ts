// 管理画面：ダッシュボード、ビール・ブルワリー・スタイルの一覧とフォーム、お問い合わせ。
// 手元では Access なしで開く（検証用と本番で閉じてあることは、tests/unit/access.test.ts と tests/worker/routes.test.ts が確かめる）。
// ほかのテストが見本の件数を当てにしているので、ここで作ったものは、ここで消す。

import { expect, test, type Page } from "@playwright/test";
import { login, memberEmail } from "#tests/e2e/helpers.ts";
import {
  SAMPLE_BEER,
  SAMPLE_BREWERY,
  SAMPLE_BREWERY_COUNT,
  SAMPLE_BREWERY_SNS,
  SAMPLE_LIGHT_BEER,
  SAMPLE_SOURCE,
  SAMPLE_SOURCE_SHOWN,
  SAMPLE_STYLE,
  SAMPLE_STYLE_COUNT,
} from "#tests/fixtures/sample-data.ts";

/** 中身の先頭だけが JPEG のファイル（サーバーは、先頭で種類を決める） */
const JPEG = { name: "写真.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]) };

/** 一覧の、その名前の行 */
const rowOf = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });

/** 行の「削除」を押して、確かめの窓で「OK」を選ぶ */
async function deleteRow(page: Page, name: string): Promise<void> {
  page.once("dialog", (dialog) => dialog.accept());
  await rowOf(page, name).getByRole("button", { name: "削除" }).click();
}

test("ダッシュボードに、確認待ちの件数が出る。「確認する」から、未確認の一覧へ進む", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveTitle("ダッシュボード | 管理画面 | Beer Link");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.getByRole("status")).toContainText("件の未確認データがあります");
  // 見本に、申請中のビールが 1 つある（ほかのテストが申請したものが、足されていることもある）
  const waiting = page.getByTestId("waiting-beers");
  expect(Number(await waiting.getByTestId("waiting-count").innerText())).toBeGreaterThanOrEqual(1);

  await waiting.getByRole("link", { name: "確認する" }).click();
  await expect(page).toHaveURL(/\/admin\/beers\?status=pending$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ビール管理");
  const row = rowOf(page, "見本の申請中ビール");
  await expect(row).toContainText("未確認");
  await expect(row.getByRole("button", { name: "確認" })).toBeVisible();
  // 確認済みのものは、未確認の一覧に出ない
  await expect(rowOf(page, SAMPLE_BEER.name)).toHaveCount(0);
  await page.getByRole("navigation", { name: "状態で絞り込む" }).getByRole("link", { name: "すべて" }).click();
  await expect(page).toHaveURL(/\/admin\/beers$/);
  await expect(rowOf(page, SAMPLE_BEER.name)).toContainText("確認済み");
});

test("メニューから、それぞれの一覧へ進める", async ({ page }, testInfo) => {
  await page.goto("/admin");
  const pages = [
    { label: "スタイル管理", path: "/admin/styles", heading: "スタイル管理" },
    { label: "ブルワリー管理", path: "/admin/breweries", heading: "ブルワリー管理" },
    { label: "お問い合わせ", path: "/admin/contacts", heading: "問い合わせ管理" },
    { label: "ビール管理", path: "/admin/beers", heading: "ビール管理" },
  ];
  for (const { label, path, heading } of pages) {
    if (testInfo.project.name === "mobile") {
      await page.locator('summary[aria-label="管理画面のメニュー"]').click();
    }
    await page.getByRole("navigation", { name: "管理画面のメニュー" }).getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page).toHaveTitle(`${heading} | 管理画面 | Beer Link`);
  }
  await expect(page.getByTestId("admin-user")).toHaveText("local@localhost");
});

test("ビールを作ると、公開のページに出る。却下にすると外れる。消すと、画像も消える", async ({ page, request }, testInfo) => {
  const name = `管理のビール ${testInfo.project.name}`;
  const publicList = `/beers?q=${encodeURIComponent(name)}`;
  await page.goto("/admin/beers");
  await page.getByRole("link", { name: "新規作成" }).click();
  await expect(page).toHaveURL(/\/admin\/beers\/new$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ビールを新規作成");

  // 「その他」のスタイルを選んだときだけ、スタイル名の欄が出る
  const custom = page.getByLabel("スタイル名（任意）");
  await expect(custom).toBeHidden();
  await page.getByLabel("ビール名 *").fill(name);
  await page.getByLabel("ブルワリー *").selectOption({ label: SAMPLE_BREWERY.name });
  await page.getByLabel("スタイル", { exact: true }).selectOption({ label: "その他" });
  await custom.fill("管理のスタイル名");
  await page.getByLabel("ABV (%)").fill("5.5");
  await page.getByLabel("IBU").fill("30");
  await page.getByLabel("短い説明").fill("管理画面から足したビール。");
  await page.getByLabel("詳細説明").fill("1 行目\n2 行目");
  await page.getByLabel("画像を選ぶ").setInputFiles(JPEG);
  await page.getByLabel("公式サイト URL").fill("https://example.com/admin-beer");
  // 新しく作るものは、はじめから確認済み
  await expect(page.getByRole("combobox", { name: "状態" })).toHaveValue("approved");
  await page.getByRole("button", { name: "作成" }).click();

  await expect(page).toHaveURL(/\/admin\/beers$/);
  const row = rowOf(page, name);
  await expect(row).toContainText("確認済み");
  await expect(row).toContainText("その他（管理のスタイル名）");
  await expect(row).toContainText("5.50%");

  // 公開のページに出る。SNS で共有したときの画像は、そのビールの写真（小さい枠）
  await page.goto(publicList);
  await expect(page.getByTestId("total-count")).toHaveText("全1件");
  await page.getByRole("main").getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /^https:\/\/beer-link\.com\/media\/beers\/admin\/[0-9a-f-]{36}\.jpg$/,
  );
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary");

  // 名前で探して、編集へ。入れたものが、そのまま入っている
  await page.goto("/admin/beers");
  await page.getByRole("searchbox", { name: "ビール名・ブルワリー名で検索" }).fill(name);
  await page.getByRole("button", { name: "検索" }).click();
  await expect(page).toHaveURL(/\/admin\/beers\?q=/);
  await expect(page.getByRole("row")).toHaveCount(2);
  await row.getByRole("link", { name: "編集" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ビールを編集");
  await expect(page.getByLabel("ビール名 *")).toHaveValue(name);
  await expect(page.getByLabel("ブルワリー *")).toHaveValue(String(SAMPLE_BREWERY.id));
  await expect(custom).toHaveValue("管理のスタイル名");
  await expect(page.getByLabel("ABV (%)")).toHaveValue("5.5");
  await expect(page.getByLabel("詳細説明")).toHaveValue("1 行目\n2 行目");
  const imageUrl = (await page.getByAltText("いまの画像").getAttribute("src")) ?? "";
  expect(imageUrl).toMatch(/^\/media\/beers\/admin\/[0-9a-f-]{36}\.jpg$/);
  expect((await request.get(imageUrl)).headers()["content-type"]).toBe("image/jpeg");

  // 却下にすると、公開のページから外れる
  await page.getByRole("combobox", { name: "状態" }).selectOption({ label: "却下" });
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/beers$/);
  await expect(row).toContainText("却下");
  await page.goto(publicList);
  await expect(page.getByTestId("total-count")).toHaveText("全0件");

  // 却下の絞り込みに出る。消すと、画像も消える（バケットにない画像は、本番の公開用のドメインへ転送する）
  await page.goto("/admin/beers?status=rejected");
  await deleteRow(page, name);
  await expect(page).toHaveURL(/\/admin\/beers\?status=rejected$/);
  await expect(row).toHaveCount(0);
  expect((await request.get(imageUrl, { maxRedirects: 0 })).status()).toBe(302);
});

test("入力に不備があれば、理由を出して、入力を残す。同じ名前のビールは作れない。ない番号は 404", async ({ page }) => {
  await page.goto("/admin/beers/new");
  await page.getByLabel("ビール名 *").fill(SAMPLE_BEER.name);
  await page.getByLabel("ブルワリー *").selectOption({ label: SAMPLE_BREWERY.name });
  await page.getByLabel("Amazon URL").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "作成" }).click();
  await expect(page.getByRole("alert")).toHaveText("Amazon URLは、http:// か https:// で始まる URL を入力してください");
  await expect(page.getByLabel("ビール名 *")).toHaveValue(SAMPLE_BEER.name);
  await expect(page.getByLabel("ブルワリー *")).toHaveValue(String(SAMPLE_BREWERY.id));

  await page.getByLabel("Amazon URL").fill("");
  await page.getByRole("button", { name: "作成" }).click();
  await expect(page.getByRole("alert")).toHaveText("このブルワリーには、同じ名前のビールが既に登録されています");
  await expect(page.getByLabel("ビール名 *")).toHaveValue(SAMPLE_BEER.name);

  for (const path of ["/admin/beers/999999/edit", "/admin/beers/abc/edit", "/admin/breweries/999999/edit", "/admin/styles/999999/edit"]) {
    expect((await page.request.get(path)).status(), path).toBe(404);
  }
});

test("会員が申請したブルワリーは、未確認の一覧に出る。中身を足して確認済みにすると、公開のページに出る", async ({ page }, testInfo) => {
  const name = `確認待ちの醸造所 ${testInfo.project.name}`;
  const email = memberEmail(testInfo, "admin-brewery");
  await login(page, email, "/submit/brewery");
  await page.getByLabel("ブルワリー名 *").fill(name);
  await page.getByRole("button", { name: "追加する" }).click();
  await expect(page.getByRole("heading", { name: "ブルワリーの追加を受け付けました" })).toBeVisible();

  // 申請した会員のマイページに、確認待ちで出る（まだ公開のページがないので、リンクにならない）
  const mine = page.getByTestId("my-submission").filter({ hasText: name });
  await page.goto("/mypage");
  await expect(mine).toContainText("確認待ち");
  await expect(mine.getByRole("link")).toHaveCount(0);

  await page.goto("/admin/breweries?status=pending");
  const row = rowOf(page, name);
  await expect(row).toContainText("未確認");
  await row.getByRole("link", { name: "編集" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ブルワリーを編集");
  await expect(page.getByTestId("submitter")).toContainText(email);
  await expect(page.getByRole("combobox", { name: "状態" })).toHaveValue("pending");
  await page.getByLabel("都道府県", { exact: true }).selectOption({ label: "東京都" });
  await page.getByLabel("公式ショップ URL").fill("https://example.com/shop");
  await page.getByRole("button", { name: "保存して確認済みにする" }).click();
  await expect(page).toHaveURL(/\/admin\/breweries$/);
  await expect(row).toContainText("確認済み");
  await expect(row).toContainText("東京都");

  // 公開のページに出る
  await page.goto(`/breweries?q=${encodeURIComponent(name)}`);
  await expect(page.getByTestId("total-count")).toHaveText("全1件");
  await page.locator("main").getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByRole("link", { name: "公式ショップ" })).toHaveAttribute("href", "https://example.com/shop");

  // マイページでは、公開中になって、公開のページへ行ける
  await page.goto("/mypage");
  await expect(mine).toContainText("公開中");
  await expect(mine.getByRole("link", { name })).toHaveAttribute("href", /^\/breweries\/\d+$/);

  // 消す。マイページからも消える
  await page.goto(`/admin/breweries?q=${encodeURIComponent(name)}`);
  await deleteRow(page, name);
  await expect(page.getByText("該当するブルワリーがありません")).toBeVisible();
  await page.goto("/mypage");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("マイページ");
  await expect(mine).toHaveCount(0);
  await page.goto("/breweries");
  await expect(page.getByTestId("total-count")).toHaveText(`全${SAMPLE_BREWERY_COUNT}件`);
});

test("ブルワリーに、読み・創業年・営業状況・公式の SNS を入れられる。ロゴは、許可の記録がなければ載せられない", async ({ page, request }, testInfo) => {
  const name = `管理の醸造所 ${testInfo.project.name}`;
  const permission = "2026-12-28 に、見本の担当者からメールで許可";
  const logoError = "ロゴを載せるときは、使う許可の記録（誰から、いつ、どの形で許可を得たか）を入力してください";
  const adminList = `/admin/breweries?q=${encodeURIComponent(name)}`;
  const row = rowOf(page, name);
  await page.goto("/admin/breweries");
  await page.getByRole("link", { name: "新規作成" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ブルワリーを新規作成");
  await page.getByLabel("ブルワリー名 *").fill(name);
  await page.getByLabel("読み").fill("かんりのじょうぞうしょ");
  await page.getByLabel("英語名").fill("Kanri Brewing");
  await page.getByLabel("創業年").fill("2020");
  // 営業状況は、はじめは「営業中」
  await expect(page.getByLabel("営業状況")).toHaveValue("open");
  await page.getByLabel("営業状況").selectOption({ label: "閉業" });
  await page.getByLabel("X の URL").fill("https://x.com/kanri_brewing");

  // 許可の記録を書かずにロゴを載せようとすると、断る。入力は残る
  await page.getByLabel("画像を選ぶ").setInputFiles(JPEG);
  await page.getByRole("button", { name: "作成" }).click();
  await expect(page.getByRole("alert")).toHaveText(logoError);
  await expect(page.getByLabel("読み")).toHaveValue("かんりのじょうぞうしょ");
  await expect(page.getByLabel("営業状況")).toHaveValue("closed");
  await page.getByLabel("ロゴの許可の記録").fill(permission);
  await page.getByLabel("画像を選ぶ").setInputFiles(JPEG);
  await page.getByRole("button", { name: "作成" }).click();
  await expect(page).toHaveURL(/\/admin\/breweries$/);
  await expect(row).toContainText("確認済み");

  // 公開のページに、入れたものが出る。許可の記録は、公開のページに出さない
  await page.goto(`/breweries?q=${encodeURIComponent(name)}`);
  await expect(page.getByTestId("total-count")).toHaveText("全1件");
  const card = page.locator("main").getByRole("link", { name });
  await expect(card).toContainText("閉業");
  await card.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByTestId("alternate-names")).toHaveText("かんりのじょうぞうしょ ／ Kanri Brewing");
  await expect(page.getByTestId("operating-status")).toContainText("閉業");
  await expect(page.getByRole("main")).toContainText("2020年");
  await expect(page.getByTestId("sns-links").getByRole("link")).toHaveText(["X"]);
  await expect(page.getByRole("main")).not.toContainText("メールで許可");
  // 管理画面から足したものには、出典の枠は出ない
  await expect(page.getByTestId("sources")).toHaveCount(0);

  // 編集に、入れたものがそのまま入っている。取り込みの記録は、ない
  await page.goto(adminList);
  await row.getByRole("link", { name: "編集" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ブルワリーを編集");
  await expect(page.getByLabel("読み")).toHaveValue("かんりのじょうぞうしょ");
  await expect(page.getByLabel("英語名")).toHaveValue("Kanri Brewing");
  await expect(page.getByLabel("創業年")).toHaveValue("2020");
  await expect(page.getByLabel("営業状況")).toHaveValue("closed");
  await expect(page.getByLabel("X の URL")).toHaveValue("https://x.com/kanri_brewing");
  await expect(page.getByLabel("ロゴの許可の記録")).toHaveValue(permission);
  await expect(page.getByTestId("import-record")).toHaveCount(0);
  const imageUrl = (await page.getByAltText("いまの画像").getAttribute("src")) ?? "";
  expect(imageUrl).toMatch(/^\/media\/breweries\/admin\/[0-9a-f-]{36}\.jpg$/);

  // ロゴが付いたままでは、許可の記録を空にできない。ロゴを外せば、空にできる（画像も消える）
  await page.getByLabel("ロゴの許可の記録").fill("");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(logoError);
  await page.getByLabel("この画像を外す").check();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/breweries$/);
  expect((await request.get(imageUrl, { maxRedirects: 0 })).status()).toBe(302);

  // 消す
  await page.goto(adminList);
  await deleteRow(page, name);
  await expect(page.getByText("該当するブルワリーがありません")).toBeVisible();
  await page.goto("/breweries");
  await expect(page.getByTestId("total-count")).toHaveText(`全${SAMPLE_BREWERY_COUNT}件`);
});

test("取り込みで入ったものの編集には、取り込みの記録が出る。集めたデータの欄に、入っている値が出る", async ({ page }) => {
  await page.goto(`/admin/breweries/${SAMPLE_BREWERY.id}/edit`);
  const record = page.getByTestId("import-record");
  await expect(record).toContainText(`data/breweries/${SAMPLE_BREWERY.importKey}.yaml`);
  await expect(record).toContainText(SAMPLE_SOURCE_SHOWN.verified);
  await expect(record.getByRole("link", { name: SAMPLE_SOURCE_SHOWN.text })).toHaveAttribute("href", SAMPLE_SOURCE.url);
  await expect(record).toContainText("ここでは直せません");
  await expect(page.getByLabel("読み")).toHaveValue(SAMPLE_BREWERY.nameKana);
  await expect(page.getByLabel("英語名")).toHaveValue(SAMPLE_BREWERY.nameEn);
  await expect(page.getByLabel("創業年")).toHaveValue(String(SAMPLE_BREWERY.foundedYear));
  await expect(page.getByLabel("営業状況")).toHaveValue("open");
  await expect(page.getByLabel("Instagram の URL")).toHaveValue(SAMPLE_BREWERY_SNS.instagram);

  // ビールの記録には、ファイルの中の key も出る
  await page.goto(`/admin/beers/${SAMPLE_BEER.id}/edit`);
  await expect(record).toContainText(`data/breweries/${SAMPLE_BREWERY.importKey}.yaml`);
  await expect(record).toContainText("key: ipa");
  await expect(page.getByLabel("読み")).toHaveValue(SAMPLE_BEER.nameKana);
  await expect(page.getByLabel("英語名")).toHaveValue(SAMPLE_BEER.nameEn);
  await expect(page.getByLabel("提供の別")).toHaveValue("regular");
  await expect(page.getByLabel("JAN コード")).toHaveValue(SAMPLE_BEER.janCode);

  // 取り込みの記録のないものには、枠を出さない
  await page.goto(`/admin/beers/${SAMPLE_LIGHT_BEER.id}/edit`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ビールを編集");
  await expect(record).toHaveCount(0);
  await expect(page.getByLabel("提供の別")).toHaveValue("seasonal");
  await expect(page.getByLabel("JAN コード")).toHaveValue("");
});

test("申請されたスタイルは、一覧の「確認」で、確認済みにできる。別名を足すと、別名でも探せる", async ({ page }, testInfo) => {
  const name = `確認待ちのスタイル ${testInfo.project.name}`;
  const otherName = `べつの名前 ${testInfo.project.name}`;
  const adminList = `/admin/styles?q=${encodeURIComponent(name)}`;
  await login(page, memberEmail(testInfo, "admin-style"), "/submit/style");
  await page.getByLabel("スタイル名 *").fill(name);
  await page.getByRole("button", { name: "追加する" }).click();
  await expect(page.getByRole("heading", { name: "スタイルの追加を受け付けました" })).toBeVisible();

  // 「確認」を押すと、確認済みになって、未確認の一覧から外れる
  await page.goto(`/admin/styles?status=pending&q=${encodeURIComponent(name)}`);
  const row = rowOf(page, name);
  await row.getByRole("button", { name: "確認" }).click();
  await expect(page).toHaveURL(/\/admin\/styles\?status=pending&q=/);
  await expect(page.getByText("該当するスタイルがありません")).toBeVisible();
  await page.goto(`/styles?q=${encodeURIComponent(name)}`);
  await expect(page.getByTestId("total-count")).toHaveText("全1件");

  // 別名（同じものを 2 回書いても 1 つ）と、味・スペックを足す
  await page.goto(adminList);
  await row.getByRole("link", { name: "編集" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("スタイルを編集");
  await page.getByLabel("別名").fill(`${otherName}\n${otherName}\n`);
  await page.getByLabel("苦味").selectOption({ label: "0（なし）" });
  await page.getByLabel("ABV（%）の最小").fill("4.5");
  await page.getByLabel("ABV（%）の最大").fill("6");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/styles$/);

  // 別名で探せる（管理画面でも、公開のページでも）
  await page.goto(`/admin/styles?q=${encodeURIComponent(otherName)}`);
  await expect(row.locator(".badge", { hasText: otherName })).toHaveCount(1);
  await page.goto(`/styles?q=${encodeURIComponent(otherName)}`);
  await expect(page.getByTestId("total-count")).toHaveText("全1件");

  // 入れたものが、フォームに戻ってくる。ほかのスタイルの別名とは、重ねられない
  await page.goto(adminList);
  await row.getByRole("link", { name: "編集" }).click();
  await expect(page.getByLabel("別名")).toHaveValue(otherName);
  await expect(page.getByLabel("苦味")).toHaveValue("0");
  await expect(page.getByLabel("ABV（%）の最小")).toHaveValue("4.5");
  await page.getByLabel("別名").fill(`${otherName}\n${SAMPLE_STYLE.otherName}`);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(`別名「${SAMPLE_STYLE.otherName}」は既に別のスタイルの別名として登録されています`);
  await expect(page.getByLabel("別名")).toHaveValue(`${otherName}\n${SAMPLE_STYLE.otherName}`);

  // 消す
  await page.goto(adminList);
  await deleteRow(page, name);
  await expect(page.getByText("該当するスタイルがありません")).toBeVisible();
  await page.goto("/styles");
  await expect(page.getByTestId("total-count")).toHaveText(`全${SAMPLE_STYLE_COUNT}件`);
});

test("「その他」のスタイル、ビールのあるブルワリー、レビューの付いたビールは、消せない", async ({ page }) => {
  await page.goto(`/admin/styles?q=${encodeURIComponent("その他")}`);
  await deleteRow(page, "その他");
  await expect(page.getByRole("alert")).toHaveText("「その他」は、スタイルが一覧にないビールのための入れ物なので、削除できません");
  await expect(rowOf(page, "その他")).toHaveCount(1);

  await page.goto(`/admin/breweries?q=${encodeURIComponent(SAMPLE_BREWERY.name)}`);
  await deleteRow(page, SAMPLE_BREWERY.name);
  await expect(page.getByRole("alert")).toContainText("ビールが登録されているので、削除できません");
  await expect(rowOf(page, SAMPLE_BREWERY.name)).toHaveCount(1);

  await page.goto(`/admin/beers?q=${encodeURIComponent(SAMPLE_BEER.name)}`);
  await deleteRow(page, SAMPLE_BEER.name);
  await expect(page.getByRole("alert")).toContainText("レビューかお気に入りが付いているので、削除できません");
  await expect(rowOf(page, SAMPLE_BEER.name)).toHaveCount(1);
});

test("届いたお問い合わせが、未対応に出る。状態を進められ、メモを残せる", async ({ page }, testInfo) => {
  const subject = `管理画面のテスト ${testInfo.project.name}`;
  await page.goto("/contact");
  await page.getByLabel("お名前 *").fill("見本 花子");
  await page.getByLabel("メールアドレス *").fill("sample-admin-contact@example.com");
  await page.getByLabel("件名 *").fill(subject);
  await page.getByLabel("お問い合わせ内容 *").fill("1 行目\n2 行目");
  await page.getByRole("button", { name: "送信する" }).click();
  await expect(page).toHaveURL(/\/contact\/complete$/);

  await page.goto("/admin/contacts");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("問い合わせ管理");
  const card = page.getByTestId("contact-card").filter({ hasText: subject });
  const tabs = page.getByRole("navigation", { name: "状態で絞り込む" });
  await expect(card).toContainText("未対応");
  await expect(card).toContainText("見本 花子 <sample-admin-contact@example.com>");
  // 未対応のものは、本文が開いている
  await expect(card.getByTestId("contact-message")).toHaveText("1 行目 2 行目");
  await expect(card.getByRole("link", { name: "メールで返信" })).toHaveAttribute(
    "href",
    `mailto:sample-admin-contact@example.com?subject=${encodeURIComponent(`Re: ${subject}`)}`,
  );

  // 確認済みにすると、未対応から外れて、確認済みに出る
  await card.getByRole("button", { name: "確認済み" }).click();
  await expect(page).toHaveURL(/\/admin\/contacts\?status=pending$/);
  await expect(card).toHaveCount(0);
  await tabs.getByRole("link", { name: /^確認済み/ }).click();
  await expect(page).toHaveURL(/\/admin\/contacts\?status=read$/);
  await expect(card).toHaveCount(1);
  // 未対応でないものは、本文を閉じてある
  await expect(card.getByTestId("contact-message")).toBeHidden();
  await card.getByText("内容を表示").click();
  await expect(card.getByTestId("contact-message")).toBeVisible();

  // メモを残す
  await card.getByLabel("管理者メモ").fill("返信はこれから");
  await card.getByRole("button", { name: "メモを保存" }).click();
  await expect(page).toHaveURL(/\/admin\/contacts\?status=read$/);
  await expect(card.getByLabel("管理者メモ")).toHaveValue("返信はこれから");

  // 完了にする。完了からは、未対応に戻せる
  await card.getByRole("button", { name: "完了" }).click();
  await expect(card).toHaveCount(0);
  await tabs.getByRole("link", { name: /^完了/ }).click();
  await expect(card.getByLabel("管理者メモ")).toHaveValue("返信はこれから");
  await expect(card.getByRole("button", { name: "返信済み" })).toHaveCount(0);
  await card.getByRole("button", { name: "未対応に戻す" }).click();
  await expect(card).toHaveCount(0);
  await page.goto("/admin/contacts");
  await expect(card).toContainText("未対応");
});
