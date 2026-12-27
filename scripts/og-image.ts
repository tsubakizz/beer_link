// SNS で共有したときに出る、サイトの画像（public/og-image.png）を作る。
// ヘッダーと同じ色とロゴで、サイト名と合言葉を並べた 1 枚。HTML を Chromium で描いて、そのまま撮る。
//
//   dip og-image
//
// 画面のテストのコンテナ（Chromium と、日本語の書体 Noto Sans CJK が入っている）で動く。
// ロゴは、静的な画像の置き場所（r2-assets.beer-link.com）から読むので、ネットワークが要る。
// 見た目を変えたいときは、下の HTML を直して、もう一度流す（出来た画像は git に入れる）。

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { LOGO_URL, OG_IMAGE, SITE_NAME, SITE_TAGLINE, SITE_URL } from "#/lib/site.ts";

const OUTPUT = fileURLToPath(new URL(`../public${OG_IMAGE.path}`, import.meta.url));

// 英数字の書体は Geist（npm のパッケージから読む）。サイトのページは端末の書体で出すので、Geist を使うのはこの画像だけ。
// どの端末で作っても同じ絵になるように、書体のファイルを HTML に埋め込む
const geist = readFileSync(fileURLToPath(import.meta.resolve("@fontsource-variable/geist/files/geist-latin-wght-normal.woff2")));

/** 後ろの泡（サイトの背景と同じ飾り）：左からの位置、上からの位置、大きさ（px） */
const BUBBLES = [
  [70, 90, 46],
  [190, 470, 84],
  [330, 60, 22],
  [960, 80, 64],
  [1090, 250, 30],
  [1056, 372, 96],
  [820, 560, 26],
  [120, 280, 18],
];

const html = `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <style>
      @font-face {
        font-family: "Geist";
        font-weight: 100 900;
        src: url("data:font/woff2;base64,${geist.toString("base64")}") format("woff2");
      }
      * { margin: 0; box-sizing: border-box; }
      body {
        width: ${OG_IMAGE.width}px;
        height: ${OG_IMAGE.height}px;
        overflow: hidden;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 36px;
        /* ヘッダーと同じ（yellow-300 → yellow-400 → amber-400） */
        background: linear-gradient(to right, #fde047, #facc15, #fbbf24);
        color: #78350f;
        font-family: "Geist", "Noto Sans CJK JP", sans-serif;
      }
      .bubble { position: absolute; border-radius: 9999px; background: rgb(255 255 255 / 0.35); }
      .brand { display: flex; align-items: center; gap: 40px; position: relative; }
      .logo {
        width: 220px;
        height: 220px;
        border-radius: 9999px;
        object-fit: cover;
        background: #fff;
        box-shadow: 0 12px 32px rgb(120 53 15 / 0.25);
      }
      h1 { font-size: 150px; font-weight: 800; letter-spacing: -0.03em; line-height: 1; }
      .tagline { font-size: 52px; font-weight: 700; letter-spacing: 0.04em; position: relative; }
      .domain { position: absolute; right: 48px; bottom: 36px; font-size: 30px; font-weight: 600; opacity: 0.8; }
    </style>
  </head>
  <body>
    ${BUBBLES.map(([left, top, size]) => `<span class="bubble" style="left:${left}px;top:${top}px;width:${size}px;height:${size}px"></span>`).join("\n    ")}
    <div class="brand">
      <img class="logo" src="${LOGO_URL}" alt="" />
      <h1>${SITE_NAME}</h1>
    </div>
    <p class="tagline">${SITE_TAGLINE}</p>
    <p class="domain">${new URL(SITE_URL).host}</p>
  </body>
</html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: OG_IMAGE.width, height: OG_IMAGE.height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: "networkidle" });
  const ready = await page.evaluate(async () => {
    await document.fonts.ready;
    const logo = document.querySelector("img");
    return { logo: (logo?.naturalWidth ?? 0) > 0, geist: document.fonts.check('800 150px "Geist"') };
  });
  if (!ready.logo) {
    throw new Error(`ロゴを読めなかった（${LOGO_URL}）。ネットワークを確かめる`);
  }
  if (!ready.geist) {
    throw new Error("書体（Geist）を読めなかった");
  }
  await page.screenshot({ path: OUTPUT, type: "png" });
  console.log(`作った：${OUTPUT}（${OG_IMAGE.width}×${OG_IMAGE.height}）`);
} finally {
  await browser.close();
}
