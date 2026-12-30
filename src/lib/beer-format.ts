// ビールとスタイルの数字の見せ方。

/** 度数。小数 2 桁で出す（旧版は decimal(4,2) の文字列をそのまま出していた。「4.60-6.20%」） */
export function formatAbv(value: number): string {
  return value.toFixed(2);
}

/** 数字が、スタイルの目安の幅のどこにあるか */
export type RangePosition = "below" | "within" | "above";

/** 幅の両端は、範囲内に入れる。数字か、幅のどちらかの端がなければ null */
export function rangePosition(value: number | null, min: number | null, max: number | null): RangePosition | null {
  if (value === null || min === null || max === null) {
    return null;
  }
  if (value < min) {
    return "below";
  }
  return value > max ? "above" : "within";
}

/**
 * SRM（色の濃さ）から、ビールの色にする。幅の真ん中を使う。どちらもなければ 5（淡い金色）
 */
function srmOf(min: number | null, max: number | null): number {
  return min && max ? (min + max) / 2 : min || max || 5;
}

const SRM_COLORS: ReadonlyArray<readonly [number, string]> = [
  [2, "#F8F4B4"],
  [4, "#F5E687"],
  [6, "#F0D84A"],
  [8, "#E8C82A"],
  [10, "#D9A81C"],
  [13, "#C48A0F"],
  [17, "#A0680A"],
  [20, "#8B5408"],
  [24, "#6D3E06"],
  [30, "#4E2A04"],
  [40, "#361E03"],
];

const SRM_DARKEST = "#1A0F02";

/** この値を超えたら、上に載せる文字を白にする。色の切れ目とそろえる（ずらすと、文字と地の比が 4.5 を割る色ができる） */
const SRM_LIGHT_TEXT_FROM = 13;

export function srmColor(min: number | null, max: number | null): string {
  const srm = srmOf(min, max);
  return SRM_COLORS.find(([upper]) => srm <= upper)?.[1] ?? SRM_DARKEST;
}

export function srmTextColor(min: number | null, max: number | null): string {
  return srmOf(min, max) > SRM_LIGHT_TEXT_FROM ? "#FFFFFF" : "#1A1A1A";
}

export type GlassShape = "pint" | "tulip" | "vase" | "flute" | "stange";

/**
 * スタイルの名前と、グラスの形。上から順に当てはめ、どれにも当たらなければパイント。
 * 一般によく知られた組み合わせ（ヴァイツェンは花瓶形、ケルシュは細い円筒など）と、一覧での見分けやすさで決めた、絵の決めごと。
 * 特定の資料の対応表は使っていない。「このスタイルはこのグラスで」という案内ではない（文章では書かない）
 */
const GLASS_SHAPES: ReadonlyArray<readonly [RegExp, GlassShape]> = [
  // 強いスタウトは、小ぶりの丸いグラスのほうが見慣れた形。ほかのスタウトはパイント
  [/インペリアルスタウト/, "tulip"],
  [/スタウト|ポーター/, "pint"],
  [/ヴァイツェン|ウィート/, "vase"],
  [/ケルシュ|アルト/, "stange"],
  [
    /IPA|ベルジャン|セゾン|トリペル|デュッベル|クアドルペル|ギャルド|ランビック|グーズ|クリーク|フランボワーズ|フランダース|アウトブライン|サワー|ゴーゼ|ヴァイセ|フルーツ|グレープ|バーレイワイン|ウィーヘヴィー/,
    "tulip",
  ],
  [/ピルスナー|ヘレス|ラガー|ボック|メルツェン|デュンケル|エクスポート|シュバルツ|ラオホ/, "flute"],
];

export function glassShape(styleName: string | null | undefined): GlassShape {
  return GLASS_SHAPES.find(([pattern]) => pattern.test(styleName ?? ""))?.[1] ?? "pint";
}

const DATE_FORMAT = new Intl.DateTimeFormat("ja-JP", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Tokyo" });

/** 日付（「2025年1月2日」）。日本の時刻で数える */
export function formatDate(date: Date): string {
  return DATE_FORMAT.format(date);
}

const TIME_PARTS = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Tokyo" });

/** 日付と時刻（「2025年1月2日 12:04」）。日本の時刻で、24 時間で数える。管理画面のお問い合わせに使う */
export function formatDateTime(date: Date): string {
  // 区切りや 0 埋めが、動かす場所（Node・Workers）の書式のデータで変わらないように、数字だけを取り出して組み立てる
  const parts = TIME_PARTS.formatToParts(date);
  const part = (type: "hour" | "minute") => (parts.find((item) => item.type === type)?.value ?? "").padStart(2, "0");
  return `${formatDate(date)} ${part("hour")}:${part("minute")}`;
}
