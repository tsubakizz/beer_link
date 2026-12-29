// SNS で共有したときに出る、サイトの画像（public/og-image.png）を作る。
// サイトと同じ色・書体・ロゴで、サイト名と合言葉を並べた 1 枚（金色の面の上に泡）。HTML を Chromium で描いて、そのまま撮る。
//
//   dip og-image
//
// 画面のテストのコンテナ（Chromium が入っている）で動く。
// ロゴは、静的な画像の置き場所（r2-assets.beer-link.com）から読むので、ネットワークが要る。
// 見た目を変えたいときは、下の HTML を直して、もう一度流す（出来た画像は git に入れる）。

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { LOGO_URL, OG_IMAGE, SITE_NAME, SITE_TAGLINE, SITE_URL } from "#/lib/site.ts";

const OUTPUT = fileURLToPath(new URL(`../public${OG_IMAGE.path}`, import.meta.url));

/** 書体のパッケージの CSS を、ファイルを埋め込んだ形にする（どの端末で作っても同じ絵になる） */
function embeddedFont(css: string): string {
  const url = import.meta.resolve(css);
  return readFileSync(fileURLToPath(url), "utf8").replaceAll(
    /url\((\.\/files\/[^)]+\.woff2)\)/g,
    (_, file: string) => `url("data:font/woff2;base64,${readFileSync(fileURLToPath(new URL(file, url))).toString("base64")}")`,
  );
}

/** 後ろの泡（ヘッダーと同じ飾り）：左からの位置、上からの位置、大きさ（px） */
const BUBBLES = [
  [610, 150, 40],
  [700, 500, 96],
  [560, 560, 28],
  [1110, 470, 60],
  [1010, 110, 24],
  [30, 540, 54],
];

const html = `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <style>
      ${embeddedFont("@fontsource-variable/bricolage-grotesque/index.css")}
      ${embeddedFont("@fontsource/line-seed-jp/700.css")}
      * { margin: 0; box-sizing: border-box; }
      body {
        width: ${OG_IMAGE.width}px;
        height: ${OG_IMAGE.height}px;
        overflow: hidden;
        position: relative;
        padding: 0 72px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        /* 面の色は src/styles/global.css の --color-lager・--color-stout・--color-foam と同じ */
        background: #ffc72e;
        color: #2b1608;
        font-family: "Bricolage Grotesque Variable", "LINE Seed JP", sans-serif;
      }
      .foam { position: absolute; inset: 0 0 auto; width: 100%; color: #fff6df; }
      .foam div { height: 44px; background: currentColor; }
      .foam svg { display: block; width: 100%; height: 40px; margin-top: -1px; }
      .bubble { position: absolute; border-radius: 9999px; background: rgb(255 255 255 / 0.35); }
      .text { position: relative; padding-top: 40px; }
      h1 { font-size: 176px; font-weight: 800; letter-spacing: -0.04em; line-height: 0.95; }
      .tagline { margin-top: 36px; font-size: 46px; font-weight: 700; font-feature-settings: "palt"; letter-spacing: 0.02em; }
      .domain { margin-top: 44px; font-size: 30px; font-weight: 600; }
      .logo { position: relative; margin-top: 40px; width: 260px; height: 260px; border-radius: 9999px; object-fit: cover; background: #fff; }
    </style>
  </head>
  <body>
    ${BUBBLES.map(([left, top, size]) => `<span class="bubble" style="left:${left}px;top:${top}px;width:${size}px;height:${size}px"></span>`).join("\n    ")}
    <div class="foam">
      <div></div>
      <svg viewBox="0 0 1200 32" preserveAspectRatio="none" fill="currentColor">
        <path d="${foamPath()}"></path>
      </svg>
    </div>
    <div class="text">
      <h1>${SITE_NAME}</h1>
      <p class="tagline">${SITE_TAGLINE}</p>
      <p class="domain">${new URL(SITE_URL).host}</p>
    </div>
    <img class="logo" src="${LOGO_URL}" alt="" />
  </body>
</html>`;

/** 泡のふちの形は、サイトの部品と同じもの */
function foamPath(): string {
  const source = readFileSync(new URL("../src/components/FoamEdge.astro", import.meta.url), "utf8");
  const path = /\bd="([^"]+)"/.exec(source)?.[1];
  if (!path) {
    throw new Error("泡のふちの形（src/components/FoamEdge.astro の path）を読めなかった");
  }
  return path;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: OG_IMAGE.width, height: OG_IMAGE.height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: "networkidle" });
  const ready = await page.evaluate(async () => {
    await document.fonts.ready;
    const logo = document.querySelector("img");
    const loaded = [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family.replaceAll(/["']/g, ""));
    return { logo: (logo?.naturalWidth ?? 0) > 0, fonts: ["Bricolage Grotesque Variable", "LINE Seed JP"].filter((family) => !loaded.includes(family)) };
  });
  if (!ready.logo) {
    throw new Error(`ロゴを読めなかった（${LOGO_URL}）。ネットワークを確かめる`);
  }
  if (ready.fonts.length > 0) {
    throw new Error(`書体（${ready.fonts.join("、")}）を読めなかった`);
  }
  await page.screenshot({ path: OUTPUT, type: "png" });
  console.log(`作った：${OUTPUT}（${OG_IMAGE.width}×${OG_IMAGE.height}）`);
} finally {
  await browser.close();
}
