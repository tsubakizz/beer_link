// 画面写真を撮る（デザインを直す前と後を、並べて見るため）。確かめはしない。ふだんの dip e2e では流れない。
//   dip e2e -- --grep @shots
// tmp/shots/current/ に、<mobile|desktop>-<名前>.png ができる（tmp/ は git に入れない）。残すときは、フォルダの名前を変える。

import { test } from "@playwright/test";
import { SAMPLE_BEER, SAMPLE_BREWERY, SAMPLE_SOUR_STYLE, SAMPLE_STYLE } from "#tests/fixtures/sample-data.ts";

const PAGES = [
  ["top", "/"],
  ["styles", "/styles"],
  ["style", `/styles/${SAMPLE_STYLE.id}`],
  ["style-empty", `/styles/${SAMPLE_SOUR_STYLE.id}`],
  ["beers", "/beers"],
  ["beer", `/beers/${SAMPLE_BEER.id}`],
  ["breweries", "/breweries"],
  ["brewery", `/breweries/${SAMPLE_BREWERY.id}`],
  ["guides", "/guides"],
  ["login", "/login"],
] as const;

for (const [name, path] of PAGES) {
  test(`画面写真 @shots ${name}`, async ({ page }, testInfo) => {
    await page.goto(path);
    await page.screenshot({ path: `tmp/shots/current/${testInfo.project.name}-${name}.png`, fullPage: true });
  });
}
