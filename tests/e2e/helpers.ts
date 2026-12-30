// 画面のテストで共通に使う操作。

import type { Page, TestInfo } from "@playwright/test";
import { E2E_EMAIL_PREFIX } from "#tests/fixtures/sample-data.ts";

/** 手元で、メールの代わりに使うコード（src/lib/auth.ts の LOCAL_OTP と同じ） */
export const LOCAL_OTP = "000000";

/**
 * テストごとの会員のメールアドレス。スマホ幅と PC 幅で別の会員にする
 * （同じメールアドレスに続けてコードを送ると、1 分待たされるため）
 */
export function memberEmail(testInfo: TestInfo, name: string): string {
  return `${E2E_EMAIL_PREFIX}${name}-${testInfo.project.name}@example.com`;
}

/** メールのコードでログインして、next へ進む */
export async function login(page: Page, email: string, next = "/beers"): Promise<void> {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByRole("button", { name: "コードを送る" }).click();
  await page.getByLabel("コード").fill(LOCAL_OTP);
  await page.getByRole("button", { name: "ログイン" }).click();
  await page.waitForURL((url) => url.pathname + url.search === next);
}
