// @ts-check
import cloudflare from "@astrojs/cloudflare";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// Docker の中では、macOS と共有しているフォルダの変更の通知が届かないので、定期的に見に行く
const inDocker = process.env.DOCKER_DEV === "1";

// 開発サーバーのポート。3000（旧 beer_link）・4321（kiyo-chihiro）・5173（grammar_drill）と重ならない番号。compose.yaml の ports と同じ
const DEV_PORT = 4331;

export default defineConfig({
  // canonical と sitemap の URL。検証用に出したときも本番の URL を指す（検証用が検索に載らないようにする意味もある）
  site: "https://beer-link.com",
  // 全ページを、リクエストのたびに Worker で描く（登録やレビューが、すぐ公開側に出るように）
  output: "server",
  // 画像は、いまは加工せずにそのまま出す（アダプターの既定だと、Cloudflare Images の binding が自動で付く）。
  // 縮小と変換（Images binding）は、画像を扱うページを移すとき（プランの §6 の 3）に入れる
  adapter: cloudflare({ imageService: "passthrough" }),
  // Astro のセッション（Workers KV）は使わない。管理画面は Cloudflare Access、会員のログインは Better Auth と D1（src/lib/auth.ts）
  session: false,
  // 旧版にあって、いまはないページ。パスワードをやめたので、ログインの画面へ送る
  redirects: {
    "/forgot-password": "/login",
    "/reset-password": "/login",
  },
  // 書体の設定（fonts）は、入れていない。端末の書体で出す（理由は src/styles/global.css の頭）
  // 別のサイトからのフォームの POST を断る（Origin を確かめる）。既定でも有効だが、書き込みの守りなので明示する
  security: { checkOrigin: true },
  server: { port: DEV_PORT, ...(inDocker ? { host: "0.0.0.0" } : {}) },
  vite: {
    plugins: [tailwindcss()],
    server: inDocker
      ? {
          // legacy/（旧 Next.js 版の写し）は見に行かない
          watch: { usePolling: true, interval: 300, ignored: ["**/legacy/**"] },
        }
      : {},
  },
});
