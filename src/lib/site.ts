// サイトの名前と URL。ページの head（title・description・canonical）に使う。文言は旧版（src/app/layout.tsx）と同じ。

export const SITE_NAME = "Beer Link";

export const SITE_TAGLINE = "知って繋がる、ビールの楽しさ";

/** 本番の URL。検証用に出したときも、canonical はここを指す（astro.config.mjs の site と同じ値） */
export const SITE_URL = "https://beer-link.com";

export const SITE_DESCRIPTION =
  "クラフトビールの情報・レビューが集まるファンサイト。ビール、ブルワリー、ビアスタイルの一覧と口コミ投稿機能を提供します。";

/** サイトの中のパスを、本番の URL にする（canonical など） */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}

/**
 * www で来たときの転送先（www なしの、同じ場所）。www でなければ null。
 * www のままだと、Google の帰り先が登録したものと合わず、ログインできない。クッキーも、www なしとは別になる
 */
export function withoutWww(url: URL): string | null {
  return url.hostname === `www.${new URL(SITE_URL).hostname}` ? `${SITE_URL}${url.pathname}${url.search}` : null;
}

/** 静的な画像（ロゴなど）を置いている R2 の公開用のドメイン（CLAUDE.md の「静的アセット」） */
export const ASSETS_BASE_URL = "https://r2-assets.beer-link.com";

/** ヘッダーのロゴ */
export const LOGO_URL = `${ASSETS_BASE_URL}/7fde81d3-c2be-4b41-8485-7ab75bf50055.webp`;

/** ヘッダーのメニュー */
export const NAV_ITEMS = [
  { href: "/beers", label: "ビール" },
  { href: "/breweries", label: "ブルワリー" },
  { href: "/styles", label: "スタイル" },
  { href: "/guides", label: "ガイド" },
] as const;

/** フッターのリンク */
export const FOOTER_LINKS = [
  { href: "/about", label: "サイトについて" },
  { href: "/terms", label: "利用規約" },
  { href: "/privacy", label: "プライバシーポリシー" },
  { href: "/contact", label: "お問い合わせ" },
] as const;

/** AdSense の所有の確認に使うメタタグの値（広告のスクリプトは、審査が通るまで読み込まない） */
export const ADSENSE_ACCOUNT = "ca-pub-8072275026982974";

/** Google タグ マネージャーのコンテナ（旧版の本番と同じもの）。読み込むかどうかは gtmIdFor が決める */
export const GTM_ID = "GTM-KD497KSD";

/**
 * そのページで読み込む GTM のコンテナ。読み込まないなら null。
 * 本番だけで読み込む（旧版と同じ。手元と検証用の閲覧を、計測に混ぜない）。管理画面では読み込まない（analytics が false）
 */
export function gtmIdFor(stage: string, analytics: boolean): string | null {
  return analytics && stage === "production" ? GTM_ID : null;
}

/** SNS で共有したときに出る、サイトの画像（public/og-image.png。scripts/og-image.ts で作る） */
export const OG_IMAGE = { path: "/og-image.png", width: 1200, height: 630, alt: `${SITE_NAME} - ${SITE_TAGLINE}` } as const;

export type ShareImage = { url: string; card: "summary" | "summary_large_image"; width?: number; height?: number; alt?: string };

/**
 * SNS で共有したときの画像。ページの画像（ビールの写真など）があれば、それを小さく出す。なければ、サイトの画像を大きく出す。
 * ページの画像は大きさがまちまちなので、横長の大きな枠（summary_large_image）には入れない
 */
export function shareImage(pageImage?: string | null): ShareImage {
  if (pageImage) {
    return { url: absoluteUrl(pageImage), card: "summary" };
  }
  return { url: absoluteUrl(OG_IMAGE.path), card: "summary_large_image", width: OG_IMAGE.width, height: OG_IMAGE.height, alt: OG_IMAGE.alt };
}

/**
 * title 要素を作る。形は「ページの名前 | Beer Link」で、ここ 1 か所で決める
 * （旧版は「| beer_link | Beer Link」のように、ページごとにばらばらだった。プランの §2 の 6）
 */
export function pageTitle(...parts: Array<string>): string {
  return [...parts, SITE_NAME].join(" | ");
}
