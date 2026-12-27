// 味の特性のレーダーチャートを、サーバーで SVG にするための計算。
// 旧版はブラウザの側で recharts が描いていた。見た目（上から時計回り、外側の半径は枠の 70%）は、それに合わせる。

export type RadarPoint = { x: number; y: number };

export type RadarAxis = {
  label: string;
  /** 軸の先 */
  end: RadarPoint;
  /** 名前を置く場所 */
  labelAt: RadarPoint;
  /** 名前のそろえ方 */
  anchor: "start" | "middle" | "end";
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

/** 枠に対する、外側の半径の割合 */
const OUTER_RATIO = 0.7;

/** 名前を、軸の先からどれだけ離すか（px） */
const LABEL_GAP = 12;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function pointsText(points: Array<RadarPoint>): string {
  return points.map(({ x, y }) => `${x},${y}`).join(" ");
}

/**
 * values は { 名前, 値 } の並び。max は値のいちばん上、rings は目盛りの数。
 * 空（null）の値は 0 として描く（旧版と同じ）
 */
export function radar(values: Array<{ label: string; value: number | null }>, size: number, max: number, ringCount = 4): Radar {
  const center = { x: size / 2, y: size / 2 };
  const outer = (size / 2) * OUTER_RATIO;
  const at = (index: number, radius: number): RadarPoint => {
    // 上（12 時）から、時計回り
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / values.length;
    return { x: round(center.x + radius * Math.cos(angle)), y: round(center.y + radius * Math.sin(angle)) };
  };

  const axes = values.map(({ label }, index) => {
    const end = at(index, outer);
    const labelAt = at(index, outer + LABEL_GAP);
    const dx = labelAt.x - center.x;
    const anchor: RadarAxis["anchor"] = Math.abs(dx) < 1 ? "middle" : dx > 0 ? "start" : "end";
    return { label, end, labelAt, anchor };
  });

  const rings: Array<string> = [];
  for (let ring = 1; ring <= ringCount; ring++) {
    rings.push(pointsText(values.map((_, index) => at(index, (outer * ring) / ringCount))));
  }

  const shape = pointsText(
    values.map(({ value }, index) => at(index, (outer * Math.min(Math.max(value ?? 0, 0), max)) / max)),
  );

  return { size, center, axes, rings, shape };
}
