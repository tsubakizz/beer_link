// ロゴのないブルワリーに出す「ラベル」の組み方（src/components/BreweryPlaceholder.astro）。
// 名前を、缶のラベルのように、大きく出す所と、小さく添える所（「ビール」「ブルワリー」「BREWING」など）に分ける。
// 色と柄は、ブルワリーの番号で決める（開くたびに変わらない。番号が続いていれば、70 軒まで同じ組み合わせにならない）。

export type LabelText = {
  /** 大きく出す行 */
  lines: Array<string>;
  /** 小さく添える言葉。名前に、造り手を表す言葉が付いていなければ null */
  sub: string | null;
};

/** 名前の終わりに付く、造り手を表す言葉。これだけが残る名前（「クラフトビール」など）では分けない */
const MAKER_WORDS = new RegExp(
  [
    "(?:クラフト)?(?:ビール工房|ビール|びーる|ビヤ|ブルワリー|ブリュワリー|ブリューイング)",
    "(?:麦酒製造|麦酒醸造所|麦酒醸造|麦酒|醸造所|醸造)",
    "BREWING(?: CO\\.?)?|BREWERY",
    "(?<=\\s)(?:BEER|LABS)",
  ]
    .map((words) => `(?:${words})$`)
    .join("|"),
  "i",
);

/** 小さく添える言葉の、大きく出す行に対する大きさ */
export const SUB_SCALE = 0.42;

/** 行の数ごとの、字の高さの上限（ラベルの高さに対する %） */
const MAX_HEIGHT = [30, 23, 17] as const;

/** 行の幅の上限（ラベルの幅に対する %）。残りは左右の余白 */
const MAX_WIDTH = 82;

/** 切れ目を探すときに使う、ラベルの幅と高さの比（一覧のカード） */
const CARD_RATIO = 1.4;

/** 英数字と記号の幅（全角 1 字を 1 とする）。ラベルの書体（Dela Gothic One）を測って、近いものどうしをまとめた値 */
const GLYPH_WIDTHS: ReadonlyArray<readonly [RegExp, number]> = [
  [/\s/, 0.25],
  [/[.,:;'’!|lji・]/, 0.35],
  [/[()[\]{}"/\\*\-ftr1]/, 0.59],
  [/[Ia-ln-vx-z?7&]/, 0.78],
  [/[MWm]/, 1.1],
  [/[!-~À-ÿ]/, 0.94],
];

/** 文字の幅の見積もり（全角 1 字を 1 とする）。サーバーでは測れないので、表から足し上げる */
export function textWidth(text: string): number {
  return Array.from(text).reduce((sum, char) => sum + (GLYPH_WIDTHS.find(([pattern]) => pattern.test(char))?.[1] ?? 1), 0);
}

/** 行を切ってよい所で分ける：空白と「・」、カタカナと漢字の境目。ひらがなの前後では切らない（「湖畔の / 杜」にしない） */
function pieces(text: string): Array<{ text: string; space: boolean }> {
  return text
    .split(/[\s・]+/)
    .filter((word) => word !== "")
    .flatMap((word) =>
      word
        .split(/(?<=[ァ-ヴー]{2})(?=[一-龠々]{2})|(?<=[一-龠々ヶ]{2})(?=[ァ-ヴ][ァ-ヴー])/)
        .map((part, index) => ({ text: part, space: index === 0 })),
    );
}

/** 字の大きさ（ラベルの幅に対する % と、高さに対する %）。小さいほうが効く */
export function labelFontSize({ lines, sub }: LabelText): { inline: number; block: number } {
  const widest = Math.max(...lines.map(textWidth), sub === null ? 0 : textWidth(sub) * SUB_SCALE);
  return {
    inline: MAX_WIDTH / Math.max(widest, 1),
    block: MAX_HEIGHT[Math.min(lines.length, MAX_HEIGHT.length) - 1] ?? MAX_HEIGHT[0],
  };
}

/** 切り方の中から、いちばん大きな字で組めるものを選ぶ（同じなら、行の少ないもの） */
function bestLines(text: string, sub: string | null): Array<string> {
  const parts = pieces(text);
  let best: { lines: Array<string>; size: number } | null = null;
  // 切れ目ごとに「切る・切らない」を全部試す。切れ目は多くて数か所。多すぎる名前は、先頭の 6 か所だけで考える
  const cuts = Math.min(Math.max(parts.length - 1, 0), 6);
  for (let mask = 0; mask < 1 << cuts; mask++) {
    const lines: Array<string> = [];
    parts.forEach((part, index) => {
      const cut = index === 0 || (index - 1 < cuts && (mask & (1 << (index - 1))) !== 0);
      if (cut) {
        lines.push(part.text);
      } else {
        lines[lines.length - 1] += (part.space ? " " : "") + part.text;
      }
    });
    if (lines.length > MAX_HEIGHT.length) continue;
    const { inline, block } = labelFontSize({ lines, sub });
    const size = Math.min(inline * CARD_RATIO, block);
    if (best === null || size > best.size + 0.5 || (Math.abs(size - best.size) <= 0.5 && lines.length < best.lines.length)) {
      best = { lines, size };
    }
  }
  return best?.lines ?? [text];
}

/** ブルワリーの名前を、ラベルの行に分ける */
export function labelText(name: string): LabelText {
  // かっこの中（英語名など）は、ラベルには出さない。続けて書いた英語（VectorBrewing）は、語の切れ目で離す
  const plain = name.replace(/[（(][^（）()]*[）)]/g, " ").replace(/\s+/g, " ").trim() || name.trim();
  const spaced = plain.replace(/([a-z])([A-Z])/g, "$1 $2");
  const maker = MAKER_WORDS.exec(spaced);
  const main = maker ? spaced.slice(0, maker.index).trim() : "";
  // 残りが 1 字もなければ、分けずに全部を大きく出す
  const sub = maker && main !== "" ? maker[0] : null;
  return { lines: bestLines(sub === null ? spaced : main, sub), sub };
}

export type LabelPalette = {
  /** 地 */
  ground: string;
  /** 柄（地に近い色。文字が上に重なる） */
  shade: string;
  /** 文字 */
  ink: string;
  /** 柄の差し色（文字の重ならない、右下の角にだけ使う） */
  accent: string;
};

/** 色の組。文字と、地・柄の比は、どれも 4.5 以上（tests/unit/brewery-label.test.ts が確かめる） */
export const LABEL_PALETTES: ReadonlyArray<LabelPalette> = [
  // ラガー
  { ground: "#f8bb20", shade: "#ffcd4f", ink: "#2b1608", accent: "#d9480f" },
  // ホップ
  { ground: "#1d5437", shade: "#174430", ink: "#ffe9a8", accent: "#f8bb20" },
  // サワー（赤い果実）
  { ground: "#b3243b", shade: "#991b31", ink: "#fff1d6", accent: "#ffb84d" },
  // スタウト
  { ground: "#2b1710", shade: "#43271b", ink: "#ffc83d", accent: "#f3e3c3" },
  // ヘイジー
  { ground: "#ffdf8e", shade: "#ffedbd", ink: "#852809", accent: "#f0801f" },
  // 仕込み水
  { ground: "#1b4f9c", shade: "#153f80", ink: "#fff3d0", accent: "#ffd34d" },
  // 泡
  { ground: "#f3ead6", shade: "#e7dabd", ink: "#1d5437", accent: "#e2672b" },
  // 銅の釜
  { ground: "#e8702f", shade: "#f28a50", ink: "#2b1008", accent: "#fff1d6" },
  // 瓶
  { ground: "#0e565c", shade: "#0a4348", ink: "#ffd9a0", accent: "#e8702f" },
  // 黒すぐり
  { ground: "#4a2148", shade: "#5b2d59", ink: "#ffcbb5", accent: "#f8bb20" },
];

export const LABEL_MOTIFS = ["rays", "waves", "bubbles", "mountains", "coaster", "hop", "wheat"] as const;
export type LabelMotif = (typeof LABEL_MOTIFS)[number];

/** 番号から、色の組と柄を決める。10 と 7 で別々に回すので、続いた 70 軒は、どれも違う組み合わせになる */
export function labelDesign(id: number): { palette: LabelPalette; motif: LabelMotif } {
  return {
    palette: LABEL_PALETTES[id % LABEL_PALETTES.length] as LabelPalette,
    motif: LABEL_MOTIFS[id % LABEL_MOTIFS.length] as LabelMotif,
  };
}
