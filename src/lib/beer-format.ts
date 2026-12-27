// ビールとスタイルの数字の見せ方。

/** 度数。小数 2 桁で出す（旧版は decimal(4,2) の文字列をそのまま出していた。「4.60-6.20%」） */
export function formatAbv(value: number): string {
  return value.toFixed(2);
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
  [17, "#A86E0A"],
  [20, "#8B5408"],
  [24, "#6D3E06"],
  [30, "#4E2A04"],
  [40, "#361E03"],
];

const SRM_DARKEST = "#1A0F02";

/** この値を超えたら、上に載せる文字を白にする */
const SRM_LIGHT_TEXT_FROM = 15;

export function srmColor(min: number | null, max: number | null): string {
  const srm = srmOf(min, max);
  return SRM_COLORS.find(([upper]) => srm <= upper)?.[1] ?? SRM_DARKEST;
}

export function srmTextColor(min: number | null, max: number | null): string {
  return srmOf(min, max) > SRM_LIGHT_TEXT_FROM ? "#FFFFFF" : "#1A1A1A";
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
