// スタイルの解説のファイル（data/styles/*.yaml）の読みと確かめ（src/lib/style-files.ts）、解説の形の読み直し（src/lib/style-guide.ts）。

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkAcrossStyleFiles, parseStyleFile, type StyleEntry } from "#/lib/style-files.ts";
import { readStyleGuide, srmColor } from "#/lib/style-guide.ts";

const TODAY = "2026-12-29";
const parse = (text: string, key = "mihon-ipa") => parseStyleFile(key, text, { today: TODAY });

const FULL = `
name: 見本IPA
summary: 見本IPAとは、ホップをたっぷり使った、苦味と香りの強いエール。
appearance: 金色から銅色。
aroma: 柑橘や松のような香り。
taste: はっきりした苦味。
mouthfeel: 中くらいの重さ。
ingredients: 淡色の麦芽と、アメリカのホップ。
pairing: 揚げ物。
glassware: 口のすぼまったグラス。
differences:
  - style: 見本ペールエール
    text: 見本IPAのほうが、苦味と度数が高い。
examples:
  - name: Mihon IPA
    brewery: Mihon Brewing
    country: アメリカ
  - name: 名前だけの銘柄
faqs:
  - q: なぜ苦いのか
    a: ホップを多く使うから。
classifications:
  - guide: BJCP 2021
    code: 21A
    name: American IPA
specs:
  abv_min: 5.5
  abv_max: 7.5
  ibu_min: 40
  ibu_max: 70
verified: 2026-12-29
sources:
  - url: https://example.com/style
    fetched: 2026-12-28
    note: 数値の幅
`;

/** FULL の 1 行を、別の行に差し替える */
const withLine = (from: string, to: string) => {
  expect(FULL).toContain(from);
  return FULL.replace(from, to);
};

describe("スタイルの解説のファイル", () => {
  it("書いた項目が、そのまま読める。書いていない数値は null", () => {
    const { entry, problems } = parse(FULL);
    expect(problems).toEqual([]);
    expect(entry).toMatchObject({
      key: "mihon-ipa",
      name: "見本IPA",
      specs: { abvMin: 5.5, abvMax: 7.5, ibuMin: 40, ibuMax: 70, srmMin: null, srmMax: null },
    });
    expect(entry?.guide).toEqual({
      summary: "見本IPAとは、ホップをたっぷり使った、苦味と香りの強いエール。",
      appearance: "金色から銅色。",
      aroma: "柑橘や松のような香り。",
      taste: "はっきりした苦味。",
      mouthfeel: "中くらいの重さ。",
      ingredients: "淡色の麦芽と、アメリカのホップ。",
      pairing: "揚げ物。",
      glassware: "口のすぼまったグラス。",
      differences: [{ style: "見本ペールエール", text: "見本IPAのほうが、苦味と度数が高い。" }],
      examples: [
        { name: "Mihon IPA", brewery: "Mihon Brewing", country: "アメリカ" },
        { name: "名前だけの銘柄", brewery: null, country: null },
      ],
      faqs: [{ question: "なぜ苦いのか", answer: "ホップを多く使うから。" }],
      classifications: [{ guide: "BJCP 2021", code: "21A", name: "American IPA" }],
      sources: [{ url: "https://example.com/style", fetched: "2026-12-28", note: "数値の幅" }],
      verifiedOn: "2026-12-29",
    });
  });

  it("名前・ひとこと・確かめた日・出典は、必ず要る", () => {
    const { entry, problems } = parse("appearance: 金色。\n");
    expect(entry).toBeNull();
    expect(problems).toEqual([
      "name：書いていない（必ず要る）",
      "summary：書いていない（必ず要る）",
      "verified：書いていない（必ず要る）",
      "sources：書いていない（どのページで確かめたかを、1 つ以上書く）",
    ]);
  });

  it("知らない項目、長すぎる文、先の日付を断る", () => {
    expect(parse(`${FULL}hisotry: 歴史\n`).problems).toEqual([expect.stringContaining("hisotry：知らない項目")]);
    expect(parse(withLine("summary: 見本IPAとは", `summary: ${"あ".repeat(201)}`)).problems).toEqual(["summary：200 文字まで（いまは 226 文字）"]);
    expect(parse(withLine("verified: 2026-12-29", "verified: 2026-12-30")).problems).toEqual(["verified：先の日付は書けない（今日は 2026-12-29）"]);
  });

  it("数値の幅は、両方書く。小さいほうが min", () => {
    expect(parse(withLine("  ibu_max: 70\n", "")).problems).toEqual(["specs の ibu_min・ibu_max：両方書くか、両方書かない"]);
    expect(parse(withLine("  abv_min: 5.5", "  abv_min: 8")).problems).toEqual(["specs の abv_min・abv_max：小さいほうを min に書く"]);
    expect(parse(withLine("  ibu_min: 40", "  ibu_min: 40.5")).problems).toEqual(["specs の ibu_min：整数で書く"]);
    expect(parse(withLine("  ibu_min: 40", "  og_min: 1.05")).problems).toEqual([
      expect.stringContaining("specs の og_min：知らない項目"),
      "specs の ibu_min・ibu_max：両方書くか、両方書かない",
    ]);
  });

  it("似たスタイルに、自分自身と、同じスタイルの 2 回目は書けない。質問には、答えが要る", () => {
    expect(parse(withLine("  - style: 見本ペールエール", "  - style: 見本IPA")).problems).toEqual(["differences の 1 件目の style：このスタイル自身は書けない"]);
    expect(parse(withLine("differences:\n", "differences:\n  - style: 見本ペールエール\n    text: もう 1 回\n")).problems).toEqual(["differences：同じスタイルを 2 回書いている"]);
    expect(parse(withLine("    a: ホップを多く使うから。\n", "")).problems).toEqual(["faqs の 1 件目の a：書いていない（必ず要る）"]);
  });

  it("同じスタイルを、2 つのファイルに書けない", () => {
    const first = parse(FULL, "a").entry as StyleEntry;
    const second = parse(FULL, "b").entry as StyleEntry;
    expect(checkAcrossStyleFiles([first, second])).toEqual(["スタイル「見本IPA」が、2 つのファイルにある（a・b）"]);
    expect(checkAcrossStyleFiles([first])).toEqual([]);
  });

  it("repo に置いてあるファイルに、不備がない", () => {
    const dir = "data/styles";
    const files = existsSync(dir) ? readdirSync(dir) : [];
    const entries: Array<StyleEntry> = [];
    for (const file of files) {
      expect(file, file).toMatch(/\.yaml$/);
      const { entry, problems } = parseStyleFile(file.replace(/\.yaml$/, ""), readFileSync(`${dir}/${file}`, "utf8"), { today: "9999-12-31" });
      expect(problems, file).toEqual([]);
      if (entry) {
        entries.push(entry);
      }
    }
    expect(checkAcrossStyleFiles(entries)).toEqual([]);
  });
});

describe("解説の形の読み直し（表の guide の列）", () => {
  it("ファイルから作ったものは、そのまま読める", () => {
    const guide = parse(FULL).entry?.guide;
    expect(readStyleGuide(JSON.parse(JSON.stringify(guide)))).toEqual(guide);
  });

  it("入っていない・ひとことか確かめた日がないものは null。中の並びは、形の合うものだけを拾う", () => {
    expect(readStyleGuide(null)).toBeNull();
    expect(readStyleGuide("文字")).toBeNull();
    expect(readStyleGuide({ summary: "ひとこと" })).toBeNull();
    expect(
      readStyleGuide({
        summary: "ひとこと",
        verifiedOn: "2026-12-29",
        appearance: 3,
        differences: [{ style: "A" }, { style: "B", text: "違い" }, "文字"],
        faqs: "文字",
      }),
    ).toMatchObject({ summary: "ひとこと", appearance: null, differences: [{ style: "B", text: "違い" }], faqs: [], examples: [] });
  });
});

describe("色の数字（SRM）を、画面の色にする", () => {
  it("薄いほど明るく、濃いほど暗い。表の外の数字は、端の色", () => {
    expect(srmColor(1)).toBe("#FFE699");
    expect(srmColor(40)).toBe("#36080A");
    expect(srmColor(0)).toBe(srmColor(1));
    expect(srmColor(80)).toBe(srmColor(40));
    expect(srmColor(5.4)).toBe(srmColor(5));
  });
});
