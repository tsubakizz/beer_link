// 味の特性（苦味・甘味・ボディ・香り・酸味）の名前と、強さの言葉。スタイルとレビューで使う。

export const FLAVORS = [
  { key: "bitterness", label: "苦味" },
  { key: "sweetness", label: "甘味" },
  { key: "body", label: "ボディ" },
  { key: "aroma", label: "香り" },
  { key: "sourness", label: "酸味" },
] as const;

export type FlavorKey = (typeof FLAVORS)[number]["key"];

export type FlavorValues = Record<FlavorKey, number | null>;

/** 味の強さのいちばん上 */
export const FLAVOR_MAX = 5;

const LEVEL_LABELS = ["弱め", "やや弱め", "普通", "やや強め", "強め"] as const;

/** 1〜5 を「弱め」〜「強め」にする。それ以外（0 や空）は null */
export function flavorLevelLabel(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isInteger(value)) {
    return null;
  }
  return LEVEL_LABELS[value - 1] ?? null;
}

export function isFlavorKey(value: string): value is FlavorKey {
  return FLAVORS.some((flavor) => flavor.key === value);
}
