// 味の特性のレーダーチャートを、サーバーで SVG にするための計算。
// 旧版はブラウザの側で recharts が描いていた。形は、本番で実際に描かれている SVG の数値に合わせてある（2026-12-28 に測った）。
//   - 上（12 時）から時計回り
//   - 外側の半径は、枠から周りの余白（recharts の既定の 5px ずつ）を引いた残りの 70%（280px の枠で 94.5px）
//   - 名前は、軸の先から 8px 外。真上の名前は点の上に、下側の名前は点の下に、横の名前は点の高さの真ん中に置く
// 旧版のコードの指定（outerRadius="70%"）だけを読んで作ると、余白の分だけ大きくなり、名前の位置もずれる。

export type RadarPoint = { x: number; y: number };

export type RadarAxis = {
  label: string;
  /** 軸の先 */
  end: RadarPoint;
  /** 名前を置く場所 */
  labelAt: RadarPoint;
  /** 名前の横のそろえ方（text-anchor） */
  anchor: "start" | "middle" | "end";
  /** 名前の縦のずらし方（dy）。点の上に置くなら 0、高さの真ん中なら 0.355em、点の下に置くなら 0.71em */
  dy: "0" | "0.355em" | "0.71em";
};

export type Radar = {
  size: number;
  center: RadarPoint;
  axes: Array<RadarAxis>;
  /** 目盛りの多角形（内側から）。points 属性にそのまま入れる */
  rings: Array<string>;
  /** 値の多角形 */
  shape: string;
};

/** 枠の周りの余白（px） */
const MARGIN = 5;

/** 余白を引いた残りに対する、外側の半径の割合 */
const OUTER_RATIO = 0.7;

/** 名前を、軸の先からどれだけ離すか（px） */
const LABEL_GAP = 8;

/** 名前を上か下に置く範囲（真上・真下から 45 度まで） */
const COS_45 = Math.cos(Math.PI / 4);

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function pointsText(points: Array<RadarPoint>): string {
  return points.map(({ x, y }) => `${x},${y}`).join(" ");
}

/**
 * values は { 名前, 値 } の並び。max は値のいちばん上。ringValues は、目盛りの多角形を描く値（内側から）。
 * 空（null）の値は 0 として描く（旧版と同じ）
 */
export function radar(
  values: Array<{ label: string; value: number | null }>,
  size: number,
  max: number,
  ringValues: ReadonlyArray<number>,
): Radar {
  const center = { x: size / 2, y: size / 2 };
  const outer = ((size - MARGIN * 2) / 2) * OUTER_RATIO;
  // 上（12 時）から、時計回り
  const angleOf = (index: number): number => -Math.PI / 2 + (2 * Math.PI * index) / values.length;
  const at = (index: number, radius: number): RadarPoint => ({
    x: round(center.x + radius * Math.cos(angleOf(index))),
    y: round(center.y + radius * Math.sin(angleOf(index))),
  });
  const radiusOf = (value: number): number => (outer * Math.min(Math.max(value, 0), max)) / max;

  const axes = values.map(({ label }, index): RadarAxis => {
    const sideways = Math.cos(angleOf(index));
    const downward = Math.sin(angleOf(index));
    const anchor = Math.abs(sideways) < 1e-5 ? "middle" : sideways > 0 ? "start" : "end";
    const dy = Math.abs(sideways) > COS_45 ? "0.355em" : downward > 0 ? "0.71em" : "0";
    return { label, end: at(index, outer), labelAt: at(index, outer + LABEL_GAP), anchor, dy };
  });

  const rings = ringValues.map((value) => pointsText(values.map((_, index) => at(index, radiusOf(value)))));
  const shape = pointsText(values.map(({ value }, index) => at(index, radiusOf(value ?? 0))));

  return { size, center, axes, rings, shape };
}
