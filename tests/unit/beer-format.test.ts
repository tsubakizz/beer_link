// 数字の見せ方（src/lib/beer-format.ts）、味の言葉（src/lib/flavors.ts）、レーダーチャートの計算（src/lib/radar.ts）。

import { describe, expect, it } from "vitest";
import { formatAbv, srmColor, srmTextColor } from "#/lib/beer-format.ts";
import { flavorLevelLabel } from "#/lib/flavors.ts";
import { radar } from "#/lib/radar.ts";

describe("度数", () => {
  it("小数 2 桁で出す（旧版の表示と同じ）", () => {
    expect(formatAbv(4.6)).toBe("4.60");
    expect(formatAbv(14)).toBe("14.00");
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
  const chart = radar(values, 200, 5);

  it("1 つ目の軸は真上。外側の半径は、枠の 70%", () => {
    expect(chart.center).toEqual({ x: 100, y: 100 });
    expect(chart.axes[0]?.end).toEqual({ x: 100, y: 30 });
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
    expect(points[0]).toBe("100,30");
    expect(points[1]).toBe("100,100");
    expect(points[2]).toBe("100,100");
  });

  it("目盛りは 4 つ。いちばん外は、軸の先を通る", () => {
    expect(chart.rings).toHaveLength(4);
    expect(chart.rings[3]?.split(" ")[0]).toBe("100,30");
  });
});
