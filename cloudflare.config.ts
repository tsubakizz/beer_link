import { bindings, defineConfig } from "cf/config";
import {
  ACCESS,
  COMPATIBILITY_DATE,
  D1_IDS,
  D1_NAMES,
  DOMAINS,
  GOOGLE_CLIENT_IDS,
  LOCAL_AUTH_SECRET,
  MEDIA_BASE_URL,
  mediaBaseUrlOf,
  R2_BUCKETS,
  type Stage,
  WORKER_NAMES,
} from "#/lib/cloudflare-resources.ts";

/**
 * mode から、どこに出すかを決める。
 *
 * - `cf dev` は mode が development → local
 * - `cf build` / `cf deploy` は、--mode を付けないと production になる。検証用は `--mode staging`（npm run deploy:staging）
 * - それ以外（テストの test など）は local
 */
function stageOf(mode: string | undefined): Stage {
  if (mode === "production") return "production";
  if (mode === "staging") return "staging";
  return "local";
}

export default defineConfig(({ mode }) => {
  const stage = stageOf(mode);
  const access = ACCESS[stage];
  const googleClientId = GOOGLE_CLIENT_IDS[stage];

  return {
    worker: {
      name: WORKER_NAMES[stage],
      compatibilityDate: COMPATIBILITY_DATE,
      // 検証用は staging.beer-link.com、本番は beer-link.com と www から出す（cloudflare-resources.ts の DOMAINS）
      domains: DOMAINS[stage],
      // workers.dev では見せない（Access をかけたドメインの脇から開かないように）。
      // 書かないと、ドメインを付けていない Worker（いまの本番）は workers.dev で見えてしまう。
      // 版ごとの URL（previewUrls）は、書かなければこの値と同じになる
      workersDev: false,
      observability: {
        enabled: true,
        logs: { enabled: true },
      },
      env: {
        // どこで動いているか。手元（local）だけ Access なしで開ける。検証用（staging）はサイト全体を Access で閉じる
        STAGE: bindings.text(stage),
        // サイト（検証用）と管理画面（本番）を閉じている Access。書くまではつながない（閉じている所は開けない）
        ACCESS_TEAM_DOMAIN: access ? bindings.text(access.teamDomain) : undefined,
        ACCESS_AUD: access ? bindings.text(access.aud) : undefined,
        // ビール・ブルワリー・スタイル・レビューなど、サイトのデータ
        DB: bindings.d1({ name: D1_NAMES[stage], id: D1_IDS[stage] }),
        // 画像の置き場所
        MEDIA: bindings.r2({ name: R2_BUCKETS[stage] }),
        // 画像の URL の頭。本番は R2 の公開用のドメイン、手元と検証用は Worker の /media（cloudflare-resources.ts）
        MEDIA_BASE_URL: bindings.text(mediaBaseUrlOf(stage)),
        // 手元と検証用の /media で、バケットにない画像を取りに行く先（本番の公開用のドメイン）
        MEDIA_FALLBACK_URL: stage === "production" ? undefined : bindings.text(MEDIA_BASE_URL),
        // ログインのクッキーに署名する鍵。手元は決まった値。検証用・本番は secret で渡す（README の「ログイン」）
        BETTER_AUTH_SECRET: stage === "local" ? bindings.text(LOCAL_AUTH_SECRET) : bindings.secret(),
        // Google でログインするための OAuth のクライアント。ID を書くまでは、Google のボタンを出さない（秘密のほうも要らない）
        GOOGLE_CLIENT_ID: bindings.text(googleClientId ?? ""),
        GOOGLE_CLIENT_SECRET: googleClientId ? bindings.secret() : bindings.text(""),
        // メールを送る Resend の鍵。手元は空（送らない）。検証用・本番は secret で渡す（README の「メール」）
        RESEND_API_KEY: stage === "local" ? bindings.text("") : bindings.secret(),
        // お問い合わせの知らせを受け取るメールアドレス。手元は空（送らない）。検証用・本番は secret で渡す
        CONTACT_EMAIL: stage === "local" ? bindings.text("") : bindings.secret(),
      },
    },
  };
});
