// 自動テスト（dip test）。画面のテストは playwright.config.ts（dip e2e）。
//
// - worker: DB を読む関数と、表の制約、R2 を使う道。本番と同じ実行環境（workerd）と、テストのファイルごとに空の D1・R2 で動かす
// - unit:   通信しない関数（Access の JWT の確かめ、画像の URL、SQL の組み立て など）と、設定どうしの食い違い。Node で動かす

import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { COMPATIBILITY_DATE, LOCAL_AUTH_SECRET, MEDIA_BASE_URL, mediaBaseUrlOf } from "#/lib/cloudflare-resources.ts";

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest(async () => ({
            miniflare: {
              compatibilityDate: COMPATIBILITY_DATE,
              d1Databases: ["DB"],
              r2Buckets: ["MEDIA"],
              // 手元（cloudflare.config.ts の local）と同じ値
              bindings: {
                STAGE: "local",
                MEDIA_BASE_URL: mediaBaseUrlOf("local"),
                MEDIA_FALLBACK_URL: MEDIA_BASE_URL,
                BETTER_AUTH_SECRET: LOCAL_AUTH_SECRET,
                GOOGLE_CLIENT_ID: "",
                GOOGLE_CLIENT_SECRET: "",
                RESEND_API_KEY: "",
                CONTACT_EMAIL: "",
                TEST_MIGRATIONS: await readD1Migrations("./migrations"),
              },
            },
          })),
        ],
        test: {
          name: "worker",
          include: ["tests/worker/**/*.test.ts"],
          setupFiles: ["tests/worker/setup.ts"],
        },
      },
      {
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
        },
      },
    ],
  },
});
