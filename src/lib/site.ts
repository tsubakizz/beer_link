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
