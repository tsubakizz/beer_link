// 数字の見せ方（src/lib/beer-format.ts）、味の言葉（src/lib/flavors.ts）、レーダーチャートの計算（src/lib/radar.ts）。

import { describe, expect, it } from "vitest";
import { formatAbv, glassShape, rangePosition, srmColor, srmTextColor } from "#/lib/beer-format.ts";
import { flavorLevelLabel } from "#/lib/flavors.ts";
import { radar } from "#/lib/radar.ts";
import { contrast } from "#tests/unit/contrast.ts";

describe("度数", () => {
  it("小数 2 桁で出す（旧版の表示と同じ）", () => {
    expect(formatAbv(4.6)).toBe("4.60");
    expect(formatAbv(14)).toBe("14.00");
  });
});

describe("スタイルの目安の幅との比べ", () => {
  it("幅の両端は、範囲内に入れる", () => {
    expect(rangePosition(5.4, 5.5, 7.5)).toBe("below");
    expect(rangePosition(5.5, 5.5, 7.5)).toBe("within");
    expect(rangePosition(7.5, 5.5, 7.5)).toBe("within");
    expect(rangePosition(7.6, 5.5, 7.5)).toBe("above");
    // 0 は「数字がない」ではない
    expect(rangePosition(0, 0, 10)).toBe("within");
  });

  it("数字か、幅のどちらかの端がなければ、比べない", () => {
    expect(rangePosition(null, 5.5, 7.5)).toBeNull();
    expect(rangePosition(6, null, 7.5)).toBeNull();
    expect(rangePosition(6, 5.5, null)).toBeNull();
  });
});

describe("SRM の色", () => {
  it("幅の真ん中で決める", () => {
    expect(srmColor(6, 14)).toBe("#D9A81C");
    expect(srmColor(25, 40)).toBe("#361E03");
    expect(srmColor(40, 60)).toBe("#1A0F02");
  });

  it("どちらもなければ、淡い金色", () => {
    expect(srmColor(null, null)).toBe("#F0D84A");
  });

  it("濃い色の上の文字は白", () => {
    expect(srmTextColor(6, 14)).toBe("#1A1A1A");
    expect(srmTextColor(25, 40)).toBe("#FFFFFF");
  });

  it("どの濃さでも、上の文字が読める（4.5 以上）", () => {
    for (let srm = 1; srm <= 60; srm += 0.5) {
      expect(contrast(srmColor(srm, srm), srmTextColor(srm, srm)), `SRM ${srm}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("グラスの形", () => {
  it.each([
    ["ヴァイツェン", "vase"],
    ["デュンケルヴァイツェン", "vase"],
    ["IPA", "tulip"],
    ["ペールエール", "pint"],
    ["白ビール", "pint"],
    ["ヘイジーIPA", "tulip"],
    ["インペリアルスタウト", "tulip"],
    ["アイリッシュスタウト", "pint"],
    ["ジャーマン・ピルスナー", "flute"],
    ["ヘレス", "flute"],
    ["ケルシュ", "stange"],
    ["アンバーエール", "pint"],
  ] as const)("%s は %s", (name, shape) => {
    expect(glassShape(name)).toBe(shape);
  });

  it("スタイルが分からなければ、パイント", () => {
    expect(glassShape(null)).toBe("pint");
  });
});

describe("味の強さの言葉", () => {
  it("1〜5 だけに言葉がある", () => {
    expect(flavorLevelLabel(1)).toBe("弱め");
    expect(flavorLevelLabel(5)).toBe("強め");
    expect(flavorLevelLabel(0)).toBeNull();
    expect(flavorLevelLabel(null)).toBeNull();
  });
});

describe("レーダーチャート", () => {
  const values = [
    { label: "苦味", value: 5 },
    { label: "甘味", value: 0 },
    { label: "ボディ", value: null },
    { label: "香り", value: 5 },
    { label: "酸味", value: 5 },
  ];
  const chart = radar(values, 200, 5, [2, 4, 5]);

  it("1 つ目の軸は真上。外側の半径は、枠から周りの余白（5px ずつ）を引いた残りの 70%", () => {
    expect(chart.center).toEqual({ x: 100, y: 100 });
    expect(chart.axes[0]?.end).toEqual({ x: 100, y: 33.5 });
    expect(chart.axes[0]?.anchor).toBe("middle");
  });

  it("時計回りに並ぶ（2 つ目は右、最後は左）", () => {
    expect(chart.axes[1]?.end.x).toBeGreaterThan(100);
    expect(chart.axes[1]?.anchor).toBe("start");
    expect(chart.axes[4]?.end.x).toBeLessThan(100);
    expect(chart.axes[4]?.anchor).toBe("end");
  });

  it("値がいちばん上なら軸の先、0 と空は真ん中", () => {
    const points = chart.shape.split(" ");
    expect(points[0]).toBe("100,33.5");
    expect(points[1]).toBe("100,100");
    expect(points[2]).toBe("100,100");
  });

  it("目盛りは、渡した値の所に描く。いちばん外は、軸の先を通る", () => {
    expect(chart.rings).toHaveLength(3);
    expect(chart.rings[0]?.split(" ")[0]).toBe("100,73.4");
    expect(chart.rings[2]?.split(" ")[0]).toBe("100,33.5");
  });

  it("名前は、軸の先から 8px 外。真上は点の上、下側は点の下、横は点の高さの真ん中に置く", () => {
    expect(chart.axes[0]?.labelAt).toEqual({ x: 100, y: 25.5 });
    expect(chart.axes.map((axis) => axis.dy)).toEqual(["0", "0.355em", "0.71em", "0.71em", "0.355em"]);
  });

  it("280px の枠では、本番の旧版（recharts）が描いていた形と同じ数値になる", () => {
    // 2026-12-28 に、本番の /styles/43 の SVG から読んだ値（小数 2 桁に丸めた）
    const real = radar(values, 280, 5, [2, 4, 5]);
    expect(real.axes.map((axis) => axis.end)).toEqual([
      { x: 140, y: 45.5 },
      { x: 229.87, y: 110.8 },
      { x: 195.55, y: 216.45 },
      { x: 84.45, y: 216.45 },
      { x: 50.13, y: 110.8 },
    ]);
    expect(real.axes.map((axis) => axis.labelAt)).toEqual([
      { x: 140, y: 37.5 },
      { x: 237.48, y: 108.33 },
      { x: 200.25, y: 222.92 },
      { x: 79.75, y: 222.92 },
      { x: 42.52, y: 108.33 },
    ]);
    expect(real.rings.map((ring) => ring.split(" ")[0])).toEqual(["140,102.2", "140,64.4", "140,45.5"]);
  });
});
