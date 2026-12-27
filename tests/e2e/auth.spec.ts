// ログイン・会員登録・ログアウト。手元ではメールを送らず、コードは決まった値（LOCAL_OTP）。

import { expect, test } from "@playwright/test";
import { LOCAL_OTP, memberEmail } from "#tests/e2e/helpers.ts";

test("メールのコードでログインすると、行き先へ進み、ヘッダーが「マイページ」になる。ログアウトできる", async ({ page }, testInfo) => {
  const email = memberEmail(testInfo, "login");
  await page.goto("/login?next=%2Fbeers");
  await expect(page).toHaveTitle("ログイン | Beer Link");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  // Google の設定がないので、ボタンは出ない
  await expect(page.getByRole("button", { name: /Google/ })).toHaveCount(0);

  await page.getByLabel("メールアドレス").fill(`  ${email.toUpperCase()} `);
  await page.getByRole("button", { name: "コードを送る" }).click();
  await expect(page.getByText(`${email} に、6 桁のコードを送りました。`)).toBeVisible();

  // 違うコードは通らない
  await page.getByLabel("コード").fill("999999");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page.getByRole("alert")).toContainText("コードが違うか、期限が切れています");

  await page.getByLabel("コード").fill(LOCAL_OTP);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/beers$/);
  // スマホでは、メニューを開くまで隠れているので、役割ではなく要素で探す
  await expect(page.locator('header a[href="/mypage"]').first()).toBeAttached();
  await expect(page.locator('header a[href="/login"]')).toHaveCount(0);

  // ログインしていれば、ログインの画面は行き先へ進む
  await page.goto("/login?next=%2Fstyles");
  await expect(page).toHaveURL(/\/styles$/);

  await page.getByRole("contentinfo").getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('header a[href="/login"]').first()).toBeAttached();
});

test("形の違うメールアドレス・コードは断る。外のサイトへは戻さない", async ({ page }) => {
  await page.goto("/login?next=https%3A%2F%2Fevil.example.com%2F");
  await expect(page.locator('input[name="next"]').first()).toHaveValue("/mypage");
  await page.getByLabel("メールアドレス").fill("a@b");
  await page.getByRole("button", { name: "コードを送る" }).click();
  await expect(page.getByRole("alert")).toHaveText("メールアドレスの形式が正しくありません");
});

test("ログアウトは、リンクを踏んだだけではできない（POST だけ）", async ({ request }) => {
  const response = await request.get("/logout");
  expect(response.status()).toBe(404);
});

test("会員登録では、表示名を付けて入れる。マイページに出る", async ({ page }, testInfo) => {
  const email = memberEmail(testInfo, "register");
  await page.goto("/register");
  await expect(page).toHaveTitle("会員登録 | Beer Link");
  await page.getByLabel("表示名（あとで変えられます）").fill("見本の新人");
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByRole("button", { name: "コードを送る" }).click();
  await page.getByLabel("コード").fill(LOCAL_OTP);
  await page.getByRole("button", { name: "会員登録" }).click();
  await expect(page).toHaveURL(/\/mypage$/);
  await expect(page.getByLabel("表示名")).toHaveValue("見本の新人");
  await expect(page.getByLabel("メールアドレス")).toHaveValue(email);
});

test("会員のページは、ログインしていなければ、ログインの画面へ進む（あとで戻れる）", async ({ page }) => {
  await page.goto("/mypage");
  await expect(page).toHaveURL(/\/login\?next=%2Fmypage$/);
  await page.goto("/beers/1/review");
  await expect(page).toHaveURL(/\/login\?next=%2Fbeers%2F1%2Freview$/);
});

test("Better Auth の入り口は、外から直接は呼べない（コードのメールを、ログインの画面を通さずに送らせない）", async ({ page, request }) => {
  await page.goto("/login");
  const origin = new URL(page.url()).origin;
  const send = await request.post("/api/auth/email-otp/send-verification-otp", {
    headers: { Origin: origin },
    data: { email: "e2e-direct@example.com", type: "sign-in" },
  });
  expect(send.status()).toBe(404);
  expect((await request.get("/api/auth/get-session")).status()).toBe(404);
  // Google から帰ってくる所も、手元では閉じている（クライアントの設定がない）
  expect((await request.get("/api/auth/callback/google?code=x&state=y")).status()).toBe(404);
});

test("コードを続けて送り直そうとすると、少し前に送ってあることを出す。そのコードで入れる", async ({ page }, testInfo) => {
  await page.goto("/login?next=%2Fbeers");
  await page.getByLabel("メールアドレス").fill(memberEmail(testInfo, "resend"));
  await page.getByRole("button", { name: "コードを送る" }).click();
  await page.getByRole("button", { name: "コードを送り直す" }).click();
  await expect(page.getByRole("status")).toContainText("少し前に送ってあります");
  await page.getByLabel("コード").fill(LOCAL_OTP);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/beers$/);
});

test("旧版のパスワードの再設定のページは、ログインの画面へ送る", async ({ request }) => {
  for (const path of ["/forgot-password", "/reset-password"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(301);
    expect(response.headers().location, path).toBe("/login");
  }
});
