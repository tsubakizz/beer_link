// 名前の並べ方。一覧と選択肢を、人が探しやすい順（辞書に近い順）に並べる。
//
// D1（SQLite）の ORDER BY は、文字コードの順にしか並べられない（照合順序は BINARY・NOCASE・RTRIM だけ）。
// そのまま使うと、ひらがなの名前がカタカナの名前より全部前、「ヴァイツェン」がいちばん後ろ、
// 大文字で始まる名前が小文字で始まる名前より全部前、になる。
// 旧版（PostgreSQL）は、かなの種類・濁点・大文字と小文字を区別しない並びだった。
// なので、名前の順が要る所は、D1 では並べず、Worker の側（ここの sortByName）で並べる。
//
// 並べ方は、辞書の並べ方（JIS X 4061）に寄せている。
//   1. まず、読みの骨組みで比べる。全角と半角、大文字と小文字、ひらがなとカタカナ、小さい字（ァ・ッ・ャ）と大きい字、
//      濁点・半濁点のあるなし、を区別しない。長音「ー」は、前の字の母音として読む（「オートミール」は「おおとみいる」）。
//      空白・「・」・記号は、ないものとして読む
//   2. 骨組みが同じなら、濁点なし → 濁点 → 半濁点（先に違いの出た字で決める）
//   3. それも同じなら、もとの名前の文字コードの順
// 英数字 → かな → 漢字、の順になる。漢字は、読みが分からないので、文字コードの順のまま（旧版も同じ）。
//
// 読み（name_kana）のある行は、名前の代わりに、読みの骨組みで並べる（「伊勢角屋麦酒」は、「い」の所に来る）。
// ただし、英数字で始まる名前は、読みがあっても、名前のまま並べる（「Brewlab.108」は、「B」の所。読みの「ふ」の所ではなく）。
// 一覧は、見えている名前で探すものなので、見えている字と、並んでいる場所を、合わせる。
//
// 旧版と違う所が 1 つある。旧版は、長音「ー」を、どのかなよりも前に置いていた（オートミール → オールド → オイスター）。
// ここでは、辞書と同じに、母音として読む（オイスター → オートミール → オールド）。
//
// 比べるのは文字コードの大小だけで、Intl.Collator や localeCompare は使わない（動かす環境で並びが変わらないようにする）。
//
// 一覧（1 ページ分だけ出すもの）は、3 段で読む。
//   1. 条件に合うものの、番号と名前だけを全部読む（件数もここで分かる）
//   2. ここで並べて、そのページの分の番号を取り出す（sortByName → pageIds）
//   3. その番号の行だけを読み直して、番号の順に並べる（inOrderOf）
// 1 で全部読むので、件数に比例して重くなる。いまは、多い表でも 100 件に満たない。万の単位になりそうなら、
// 並べるためのキーを列に持って、D1 の側で並べる形に変える。

import { ITEMS_PER_PAGE } from "#/lib/pagination.ts";

/** 小さい字 → 大きい字 */
const LARGE_KANA: ReadonlyMap<string, string> = new Map(
  Object.entries({ ぁ: "あ", ぃ: "い", ぅ: "う", ぇ: "え", ぉ: "お", っ: "つ", ゃ: "や", ゅ: "ゆ", ょ: "よ", ゎ: "わ", ゕ: "か", ゖ: "け" }),
);

/** かな → その母音（長音「ー」の読み替えに使う）。「ん」のあとの「ー」は「ん」と読む */
const VOWEL_OF: ReadonlyMap<string, string> = new Map(
  Object.entries({
    あ: "あかさたなはまやらわ",
    い: "いきしちにひみりゐ",
    う: "うくすつぬふむゆる",
    え: "えけせてねへめれゑ",
    お: "おこそとのほもよろを",
    ん: "ん",
  }).flatMap(([vowel, row]) => [...row].map((kana) => [kana, vowel] as const)),
);

const LONG_VOWEL_MARK = "ー";

/** 字に付く印（濁点・半濁点、ラテン文字のアクセント） */
const MARK = /\p{M}/u;

/** 骨組みに入れる字（文字と数字）。空白・記号は入れない */
const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;

/** 印の重さ。なし（0）→ 濁点 → 半濁点 → そのほか（アクセントなど） */
function markWeight(mark: string): number {
  if (mark === "\u3099") {
    return 1;
  }
  return mark === "\u309a" ? 2 : 3;
}

/** カタカナ（ァ〜ヶ）を、ひらがなにする */
function toHiragana(char: string): string {
  const code = char.codePointAt(0) ?? 0;
  return code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : char;
}

/** 名前の、読みの骨組み（上の 1）と、骨組みの字ごとの印の重さ（上の 2） */
function skeleton(name: string): { letters: string; marks: string } {
  const letters: Array<string> = [];
  // 骨組みの字ごとの、印の重さ
  const marks: Array<number> = [];
  // 直前の字を、骨組みに入れたか（外した字に付いた印や長音を、その前の字のものにしない）
  let kept = false;
  // NFKD：全角の英数字・半角のカタカナなどをふつうの字にし、濁点などの印を字から離す
  for (const char of name.normalize("NFKD").toLowerCase()) {
    if (MARK.test(char)) {
      if (kept) {
        marks[marks.length - 1] = Math.max(marks.at(-1) ?? 0, markWeight(char));
      }
      continue;
    }
    if (char === LONG_VOWEL_MARK) {
      const vowel: string | undefined = kept ? VOWEL_OF.get(letters.at(-1) ?? "") : undefined;
      kept = vowel !== undefined;
      if (vowel !== undefined) {
        letters.push(vowel);
        marks.push(0);
      }
      continue;
    }
    kept = LETTER_OR_NUMBER.test(char);
    if (kept) {
      const hiragana = toHiragana(char);
      letters.push(LARGE_KANA.get(hiragana) ?? hiragana);
      marks.push(0);
    }
  }
  return { letters: letters.join(""), marks: marks.join("") };
}

/** 骨組みが、英数字で始まる */
const STARTS_WITH_ALPHANUMERIC = /^[a-z0-9]/;

/**
 * 並べるためのキー。キーどうしを文字コードの順（< と >）で比べると、名前の順になる。
 * 形は「骨組み、印、もとの名前」を U+0000 でつないだもの（U+0000 はどの字よりも小さいので、短い骨組みが先に来る）。
 * 読みを渡すと、骨組みと印は、読みのものになる（英数字で始まる名前を除く。理由は、このファイルの頭）
 */
export function sortKey(name: string, kana?: string | null): string {
  const own = skeleton(name);
  const { letters, marks } = kana && !STARTS_WITH_ALPHANUMERIC.test(own.letters) ? skeleton(kana) : own;
  return `${letters}\u0000${marks}\u0000${name}`;
}

/**
 * 似た名前を見つけるためのキー。同じキーの名前どうしは、全角と半角・大文字と小文字・ひらがなとカタカナ・小さい字と大きい字・
 * 長音の書き方・空白と記号、の違いしかない。濁点・半濁点の違いは、別の名前として扱う（「ポーター」と「ボーダー」）
 */
export function similarityKey(name: string): string {
  const { letters, marks } = skeleton(name);
  return `${letters}\u0000${marks}`;
}

/** 文字の中のカタカナを、ひらがなにする（読みの列は、ひらがなで持っている。探す言葉を、それに合わせる） */
export function kanaToHiragana(text: string): string {
  return [...text].map(toHiragana).join("");
}

/** 文字の中のひらがな（ぁ〜ゖ）を、カタカナにする */
export function kanaToKatakana(text: string): string {
  return [...text]
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 0x60) : char;
    })
    .join("");
}

/** 名前の順に並べた写しを返す。読み（nameKana）を持つ行は、読みで並べる。同じ名前どうしは、渡された順のまま */
export function sortByName<T extends { name: string; nameKana?: string | null }>(rows: ReadonlyArray<T>): Array<T> {
  return rows
    .map((row) => ({ row, key: sortKey(row.name, row.nameKana) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map(({ row }) => row);
}

/** 並べ終えた行から、そのページ（1 から）の分の番号を取り出す */
export function pageIds(sorted: ReadonlyArray<{ id: number }>, page: number, perPage: number = ITEMS_PER_PAGE): Array<number> {
  return sorted.slice((page - 1) * perPage, page * perPage).map((row) => row.id);
}

/**
 * 並びの中の、その番号の次から、ひと回り（終わりまで行ったら頭に戻る。その番号のものは入れない）。
 * 「ほかのビール」を数件だけ出すときに使う。いつも頭から取ると、どのページにも同じものが並ぶ
 */
export function followingOf<T extends { id: number }>(rows: ReadonlyArray<T>, id: number): Array<T> {
  const at = rows.findIndex((row) => row.id === id);
  return at === -1 ? [...rows] : [...rows.slice(at + 1), ...rows.slice(0, at)];
}

/** 行を、番号の並びの順にする（番号で読み直した行は、順が決まっていない）。読めなかった番号は飛ばす */
export function inOrderOf<T extends { id: number }>(ids: ReadonlyArray<number>, rows: ReadonlyArray<T>): Array<T> {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}
