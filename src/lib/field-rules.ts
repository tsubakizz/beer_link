// ブルワリーとビールの項目の決まりのうち、集めたデータのファイル（data-files.ts）と、管理画面のフォーム（admin-forms.ts）で同じにするもの。
// どちらから入れても、同じ値だけが入るようにする。

/** 読み。ひらがなと「ー」だけ（並べるのと、探すのに使う） */
export const KANA_PATTERN = /^[ぁ-ゖー]+$/;

/** 公式の SNS として書ける、URL のホスト（頭の www. は、あってもよい） */
export const SNS_HOSTS = {
  x: ["x.com", "twitter.com"],
  instagram: ["instagram.com"],
  facebook: ["facebook.com"],
} as const satisfies Record<string, ReadonlyArray<string>>;

export type SnsKind = keyof typeof SNS_HOSTS;

/** 画面での呼び名 */
export const SNS_LABELS: Record<SnsKind, string> = { x: "X", instagram: "Instagram", facebook: "Facebook" };

/** URL のホストが、決めたもののどれかか。URL として読めなければ false */
export function hasHost(url: string, hosts: ReadonlyArray<string>): boolean {
  try {
    return hosts.includes(new URL(url).hostname.replace(/^www\./, ""));
  } catch {
    return false;
  }
}

/** 日本の、緯度と経度のおおよその範囲。都道府県のあるブルワリーが、この外なら、書き間違い（逆に書いた、など） */
const JAPAN = { latitude: [20, 46], longitude: [122, 154] } as const;

export function isInJapan(latitude: number, longitude: number): boolean {
  return latitude >= JAPAN.latitude[0] && latitude <= JAPAN.latitude[1] && longitude >= JAPAN.longitude[0] && longitude <= JAPAN.longitude[1];
}

/** JAN コード（8 桁か 13 桁）として、最後の桁（検査用の数字）まで合っているか */
export function isJanCode(value: string): boolean {
  if (!/^(?:\d{8}|\d{13})$/.test(value)) {
    return false;
  }
  const digits = [...value].map(Number);
  const check = digits.pop();
  // 検査の桁の隣から左へ、3・1・3・1…を掛けて足す
  const sum = digits.reverse().reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** ビールの補足情報に書ける見出し。画面には、この順で出す */
export const SUPPLEMENT_LABELS = ["原材料", "ホップ", "麦芽", "酵母", "造り方", "合う料理", "飲みごろの温度", "受賞歴", "名前の由来"] as const;

export type SupplementLabel = (typeof SUPPLEMENT_LABELS)[number];
export type SupplementItem = { label: SupplementLabel; text: string };

/** 補足情報の全体の長さ */
export const SUPPLEMENT_MAX = 2000;

const isSupplementLabel = (value: string): value is SupplementLabel => (SUPPLEMENT_LABELS as ReadonlyArray<string>).includes(value);

/**
 * ビールの補足情報（1 行に 1 つ、「見出し：中身」）を、見出しと中身の並びにする。並びは、SUPPLEMENT_LABELS の順。
 * 形の違う行・知らない見出し・同じ見出しの 2 回目は、並びに入れずに、不備として返す
 */
export function parseSupplement(value: string | null): { items: Array<SupplementItem>; problems: Array<string> } {
  const found = new Map<SupplementLabel, string>();
  const problems: Array<string> = [];
  for (const line of (value ?? "").split("\n").map((text) => text.trim())) {
    if (line === "") {
      continue;
    }
    const [, label = "", text = ""] = /^([^：:]+)[：:](.*)$/.exec(line) ?? [];
    if (!isSupplementLabel(label.trim()) || text.trim() === "") {
      problems.push(`「${line.slice(0, 20)}」は「見出し：中身」の形ではない（見出しは ${SUPPLEMENT_LABELS.join("・")}）`);
    } else if (found.has(label.trim() as SupplementLabel)) {
      problems.push(`「${label.trim()}」を 2 回書いている`);
    } else {
      found.set(label.trim() as SupplementLabel, text.trim());
    }
  }
  const items = SUPPLEMENT_LABELS.flatMap((label) => {
    const text = found.get(label);
    return text === undefined ? [] : [{ label, text }];
  });
  return { items, problems };
}
