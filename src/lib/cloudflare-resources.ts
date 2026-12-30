// Cloudflare 上の資源（Worker・D1・R2・Access）の名前と id。cloudflare.config.ts と、DB を準備するときのコマンドで同じ値を使う。
// cloudflare.config.ts が import したファイルは、開発サーバーの Worker から読めなくなる。Worker で使う値は binding で渡す。

/** どこに出すか。`cf dev` と `cf build`（--mode なし）の違いは、cloudflare.config.ts の stageOf を参照 */
export type Stage = "local" | "staging" | "production";

/** Workers の実行環境の日付。自動テスト（vitest.config.ts）でも同じ値を使う */
export const COMPATIBILITY_DATE = "2026-12-16";

/**
 * Worker の名前。検証用と本番で別の Worker にする。
 *
 * - staging：旧 Next.js 版の検証用と同じ名前。初めて出したときに、旧版の検証用と入れ替わる（ドメインは付いたまま）
 * - production：旧 Next.js 版（beer-link-production）とは別の名前。切り替えるまで、旧版はそのまま動き続ける
 */
export const WORKER_NAMES = {
  local: "beer-link-local",
  staging: "beer-link-staging",
  production: "beer-link",
} as const satisfies Record<Stage, string>;

/** 本番のドメイン。サイトの URL（src/lib/site.ts の SITE_URL）と同じ */
export const SITE_DOMAIN = "beer-link.com";

/**
 * Worker に付けるドメイン（デプロイのときに DNS と証明書が作られる）。workers.dev では見せない。
 *
 * - staging：旧版の検証用に付いているものと同じ
 * - production：2026-12-30 に、切り替えのために書いた。旧版の Worker（beer-link-production）から外してから出す（docs/release-steps.md の 5）。
 *   www で来た人は、www なしへ転送する（src/lib/site.ts の withoutWww）
 */
export const DOMAINS: Record<Stage, Array<string> | undefined> = {
  local: undefined,
  staging: [`staging.${SITE_DOMAIN}`],
  production: [SITE_DOMAIN, `www.${SITE_DOMAIN}`],
};

/** D1 の名前（Cloudflare 上の表示名） */
export const D1_NAMES = {
  local: "beer-link-local",
  staging: "beer-link-staging",
  production: "beer-link",
} as const satisfies Record<Stage, string>;

/**
 * D1 の id。
 *
 * - local：手元（`cf dev` と `cf d1 … --local`）で使う、決め打ちの id。Cloudflare 上には存在しない。
 *   `cf d1 … --local` は id（UUID）でしか DB を指せないので、手元にも決まった id を持たせる
 * - staging / production：`cf d1 create`（置き場所の希望は apac）で作ったら、表示された id を書く（README の「検証用に出す」）。
 *   書くまでは undefined
 */
export const D1_IDS: Record<Stage, string | undefined> = {
  local: "a0ee6007-5a1c-4814-b19e-1bcad0fe02e0",
  // 2026-12-27 に作った（beer-link-staging）
  staging: "6cedf936-5094-4bb0-acd9-d1e923a0e90c",
  // 2026-12-30 に作った（beer-link）
  production: "59ed8dd2-a1b2-46e6-a7e0-eb944c0ba48f",
};

/**
 * 画像を配るドメイン（本番のバケットに付いている、R2 の公開用のドメイン）。旧版の画像もここにある。
 * DB には R2 のキーだけを持ち、表示のときにこの頭と組み合わせる（src/lib/media.ts）
 */
export const MEDIA_BASE_URL = "https://r2.beer-link.com";

/**
 * 手元と検証用で、画像を配る道（src/pages/media/[...key].ts）。
 * 公開用のドメインは本番のバケットにしかつながっていないので、手元と検証用のバケットに上げた画像は Worker から配る。
 * バケットにない画像（本番のデータを写してきたときの画像）は、公開用のドメインへ転送する
 */
export const MEDIA_ROUTE = "/media";

/** 画像の URL の頭。本番は公開用のドメインから直接、手元と検証用は Worker から */
export function mediaBaseUrlOf(stage: Stage): string {
  return stage === "production" ? MEDIA_BASE_URL : MEDIA_ROUTE;
}

/**
 * 画像（利用者や管理画面から上げるもの）を置く R2 のバケットの名前。
 *
 * - local：手元のシミュレーション。名前に意味はない
 * - staging / production：旧版と同じバケットを使い続ける
 */
export const R2_BUCKETS = {
  local: "beer-link-local-public",
  staging: "beer-link-staging-public",
  production: "beer-link-production-public",
} as const satisfies Record<Stage, string>;

/** サイトを閉じている Cloudflare Access の設定。Worker は、Access が付けた JWT をこの値で確かめる */
export type AccessSettings = {
  /** Zero Trust のチームのドメイン（https://<チーム名>.cloudflareaccess.com） */
  teamDomain: string;
  /** Access のアプリの Application Audience (AUD) Tag */
  aud: string;
};

/**
 * Access のアプリ。
 *
 * - local：Access がないので、確かめずに通す（手元だけ。src/lib/access.ts）
 * - staging：サイト全体（staging.beer-link.com）を閉じるアプリ
 * - production：管理画面（beer-link.com/admin）だけを閉じるアプリ
 *
 * staging / production は、Zero Trust → Access → Applications でアプリを作り、AUD を見て書く（README の「検証用に出す」）。
 * 書くまでは undefined で、そのあいだ検証用はどのページも、本番は管理画面が、開けない（403）
 */
export const ACCESS: Record<Stage, AccessSettings | undefined> = {
  local: undefined,
  // 検証用は、staging.beer-link.com の全体を閉じる Access のアプリ（2026-12-27 に作った）。
  // チーム名はアカウントに 1 つで、kiyo-chihiro と同じ
  staging: { teamDomain: "https://tsubakizz.cloudflareaccess.com", aud: "e845d3a2377a99a05579f95e92bee5caf854ea537380711e68fcb54404ea1485" },
  // 本番は、beer-link.com/admin だけを閉じる Access のアプリ（2026-12-30 に作った）
  production: { teamDomain: "https://tsubakizz.cloudflareaccess.com", aud: "ce0373c6c9d830a26a2dbf4802125fb5dba48d2c173400c8b20e1c4c890e87dc" },
};

/**
 * Google でログインするための OAuth のクライアント ID（秘密ではない。秘密のほうは secret の GOOGLE_CLIENT_SECRET）。
 * 書いていない環境では、Google のボタンを出さない（メールのコードだけで入る）。用意のしかたは README の「ログイン」
 */
export const GOOGLE_CLIENT_IDS: Record<Stage, string | undefined> = {
  local: undefined,
  staging: "290581108765-ppgutdugd8v8u26q770guvdnjij3hras.apps.googleusercontent.com",
  production: "290581108765-al78aaje6rntbepglmoe9i9d12co671i.apps.googleusercontent.com",
};

/** 手元でクッキーに署名する鍵。手元だけの値で、検証用・本番は secret（BETTER_AUTH_SECRET）で渡す */
export const LOCAL_AUTH_SECRET = "local-only-auth-secret-not-for-deploy-0123456789";
