// ロゴのないブルワリーのラベル：名前の分け方、色の組（読める濃さか）、番号からの決め方。

import { describe, expect, test } from "vitest";
import { LABEL_MOTIFS, LABEL_PALETTES, labelDesign, labelFontSize, labelText, textWidth } from "#/lib/brewery-label.ts";
import { contrast } from "#tests/unit/contrast.ts";

describe("名前の分け方", () => {
  test.each([
    ["スワンレイクビール", ["スワンレイク"], "ビール"],
    ["あわぢびーる", ["あわぢ"], "びーる"],
    ["反射炉ビヤ", ["反射炉"], "ビヤ"],
    ["立飛麦酒醸造所", ["立飛"], "麦酒醸造所"],
    ["希望の丘醸造所", ["希望の丘"], "醸造所"],
    ["滝川クラフトビール工房", ["滝川"], "クラフトビール工房"],
    ["阿波岐原クラフトブルワリー", ["阿波岐原"], "クラフトブルワリー"],
    ["KURASHIKI BREWING CO.", ["KURASHIKI"], "BREWING CO."],
    ["KIX BEER", ["KIX"], "BEER"],
    // 続けて書いた英語は、語の切れ目で離す
    ["VectorBrewing", ["Vector"], "Brewing"],
    ["OGABREWING", ["OGA"], "BREWING"],
  ])("%s は、造り手を表す言葉を小さく添える", (name, lines, sub) => {
    expect(labelText(name)).toEqual({ lines, sub });
  });

  test.each([
    ["米沢ジャックスブルワリー", ["米沢", "ジャックス"]],
    ["ヘリオス酒造沢内醸造所", ["ヘリオス", "酒造沢内"]],
    ["DistantShoresBrewing", ["Distant", "Shores"]],
    ["FUJI PREMIUM BREWING", ["FUJI", "PREMIUM"]],
  ])("%s のように長い名前は、切れ目で行を分ける", (name, lines) => {
    expect(labelText(name).lines).toEqual(lines);
  });

  test("ひらがなの前後では、行を分けない", () => {
    expect(labelText("湖畔の杜ビール").lines).toEqual(["湖畔の杜"]);
  });

  test("かっこの中は出さない。造り手を表す言葉がなければ、全部を大きく出す", () => {
    expect(labelText("宇佐美麦酒製造（Usami Brewery）")).toEqual({ lines: ["宇佐美"], sub: "麦酒製造" });
    expect(labelText("TOSACO")).toEqual({ lines: ["TOSACO"], sub: null });
    expect(labelText("クラフトビール")).toEqual({ lines: ["クラフトビール"], sub: null });
    // かっこだけの名前でも、空にしない
    expect(labelText("（仮）").lines).toEqual(["（仮）"]);
  });

  test("字の大きさは、いちばん長い行（添える言葉も含む）が、ラベルの幅に収まる", () => {
    for (const name of ["六甲ビール", "滝川クラフトビール工房", "ノースアイランドビール", "ISHINOMAKI HOP WORKS", "あ"]) {
      const text = labelText(name);
      const { inline } = labelFontSize(text);
      for (const line of text.lines) {
        expect(textWidth(line) * inline, name).toBeLessThanOrEqual(82.01);
      }
    }
  });
});

describe("色と柄", () => {
  test.each(LABEL_PALETTES.map((palette) => [palette.ground, palette]))("%s：文字は、地の上でも柄の上でも読める（4.5 以上）", (_, palette) => {
    expect(contrast(palette.ink, palette.ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.ink, palette.shade)).toBeGreaterThanOrEqual(4.5);
  });

  test("同じ番号なら、いつも同じ。続いた 70 軒は、どれも違う組み合わせになる", () => {
    expect(labelDesign(12)).toEqual(labelDesign(12));
    const designs = Array.from({ length: 70 }, (_, index) => {
      const { palette, motif } = labelDesign(index + 1);
      return `${palette.ground} ${motif}`;
    });
    expect(new Set(designs).size).toBe(LABEL_PALETTES.length * LABEL_MOTIFS.length);
  });
});
