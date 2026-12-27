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

/**
 * title 要素を作る。形は「ページの名前 | Beer Link」で、ここ 1 か所で決める
 * （旧版は「| beer_link | Beer Link」のように、ページごとにばらばらだった。プランの §2 の 6）
 */
export function pageTitle(...parts: Array<string>): string {
  return [...parts, SITE_NAME].join(" | ");
}
