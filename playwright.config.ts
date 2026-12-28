// 画面のテスト（dip e2e）。コンテナの中で、マスターデータと見本データ（tests/fixtures/sample-data.ts）を入れ直してから開発サーバーを立て、Chromium で開く。
// 時間がかかるので、ふだんは流さない。検証用・本番に出す前に流す。

import { defineConfig, devices } from "@playwright/test";

// 開発サーバー（astro.config.mjs の DEV_PORT）とは別の番号。手元で dip up していても、ぶつからない
const PORT = 4332;
const baseURL = `http://127.0.0.1:${PORT}`;

const mobile = devices["Pixel 7"];
const desktop = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } };

// 画面写真（tests/e2e/shots.spec.ts）は、ふだんは流さない。撮るときは dip e2e -- --grep @shots
const takingShots = process.argv.some((arg) => arg.includes("@shots"));

export default defineConfig({
  testDir: "tests/e2e",
  grepInvert: takingShots ? undefined : /@shots/,
  outputDir: "test-results",
  // 1 つの開発サーバーと 1 つの D1 を使い回すので、順に流す
  workers: 1,
  forbidOnly: true,
  reporter: [["line"]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    trace: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    { name: "mobile", use: mobile },
    { name: "desktop", use: desktop },
  ],
  webServer: {
    // cf dev の -- より後ろは、開発サーバー（astro dev）へそのまま渡る。
    // --ignore-lock：手元で動かしている開発サーバー（dip up）の記録（.astro の中のロックファイル。Mac と共有）を見ずに、別に立てる
    command: `node scripts/db.ts sample && npx cf dev -- --host 127.0.0.1 --port ${PORT} --ignore-lock`,
    url: `${baseURL}/healthz`,
    reuseExistingServer: false,
    timeout: 180_000,
    // cf は開発サーバーを子プロセスとして動かす。止めるときは、子へ伝わる SIGTERM を使う（既定の SIGKILL だと子が残り、テストが終わらない）
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    stdout: "ignore",
    stderr: "pipe",
  },
});
