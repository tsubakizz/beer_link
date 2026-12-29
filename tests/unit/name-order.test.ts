// 名前の並べ方（src/lib/name-order.ts）。
// 例に使っている名前は、本番にあるスタイル・ブルワリー・ビールの名前。本番（旧版）の並びと比べて確かめたもの（2026-12-28）。

import { describe, expect, it } from "vitest";
import { followingOf, inOrderOf, kanaToHiragana, kanaToKatakana, pageIds, similarityKey, sortByName, sortKey } from "#/lib/name-order.ts";

const namesOf = (rows: Array<{ name: string }>): Array<string> => rows.map((row) => row.name);

/** この並びが、名前の順であること。どの順で渡しても、この並びになる */
function expectOrder(expected: Array<string>): void {
  const rows = expected.map((name) => ({ name }));
  const everyOther = [...rows.filter((_, index) => index % 2 === 1), ...rows.filter((_, index) => index % 2 === 0)];
  expect(namesOf(sortByName([...rows].reverse()))).toEqual(expected);
  expect(namesOf(sortByName(everyOther))).toEqual(expected);
}

describe("名前の順", () => {
  it("ひらがなとカタカナを区別しない", () => {
    expectOrder([
      "あわぢびーる",
      "ウッドミルブルワリー・京都",
      "オラホビール",
      "くじゅう高原ビール",
      "クラフトバンク",
      "さがみビール",
      "スワンレイクビール",
      "つくばブルワリー",
    ]);
  });

  it("濁点・半濁点のあるなしを区別しない。「ヴ」は「ウ」の所に来る", () => {
    expectOrder(["インペリアルスタウト", "ヴァイツェン", "ヴァイツェンボック", "ウィーヘヴィー", "ウィンナーラガー", "ウエストコーストIPA"]);
    expectOrder([
      "バーレイワイン",
      "バルチックポーター",
      "ビエール・ド・ギャルド",
      "ピルスナー",
      "フォーリン・エクストラスタウト",
      "ブラゴット",
      "ブラックIPA",
      "フランダース・レッドエール",
      "フランボワーズ",
      "ブリュットIPA",
      "フルーツビール",
      "フルーツランビック",
    ]);
    expectOrder(["デュッベル", "デュンケル", "デュンケルヴァイツェン", "ドッペルボック", "トリペル", "ドルトムンダー・エクスポート", "トロピカルスタウト"]);
  });

  it("大文字と小文字を区別しない。空白と記号は、ないものとして読む", () => {
    expectOrder(["DD4D BREWING", "DistantShoresBrewing", "FUJI PREMIUM BREWING"]);
    expectOrder(["HINO BREWING", "HOJO Brewing", "HOPDOG BREWING", "HORSEHEAD LABS"]);
    expectOrder(["TOSACO", "VectorBrewing", "VOYAGER BREWING", "Y.MARKET BREWING", "Y.Y.G. BREWERY"]);
    expectOrder(["チェコ・アンバーラガー", "チェコ・ダークラガー"]);
  });

  it("小さい字（ァ・ッ・ャ）は、大きい字として読む", () => {
    expectOrder(["ジャーマン・ピルスナー", "シュバルツビア", "スタウト", "セゾン", "セッションIPA", "セツナ"]);
  });

  it("長音「ー」は、前の字の母音として読む（辞書と同じ。旧版は、どのかなよりも前に置いていた）", () => {
    // 旧版：オートミール → オールド → オイスター
    expectOrder(["ウエストコーストIPA", "オイスタースタウト", "オートミールスタウト", "オールドエール", "カタリナサワー"]);
    // 旧版：グーズ → クアドルペル
    expectOrder(["クアドルペル", "グーズ", "クリーク", "クリームエール", "クリスタルヴァイツェン", "クワス"]);
    // 旧版：ペールエール → ヘイジーIPA
    expectOrder(["ヘイジーIPA", "ペールエール", "ベストビター", "ペストリースタウト"]);
    // ここは旧版と同じ
    expectOrder(["ゴーゼ", "コールドIPA"]);
    expectOrder(["ヘレス", "ポーター", "ボック", "ホワイトIPA"]);
    expectOrder(["ライIPA", "ラオホビア", "ラガー", "ランビック", "レッドIPA"]);
  });

  it("「ん」のあとの「ー」は「ん」。かなの後ろにない「ー」は、ないものとして読む", () => {
    // 「コンー」は「こんん」（ないものとして読むなら、「コンロ」より前に来る）
    expectOrder(["コンロ", "コンン", "コンー"]);
    expectOrder(["A", "ーB", "C"]);
  });

  it("英数字 → かな → 漢字の順。漢字は、文字コードの順", () => {
    expectOrder([
      "#006 KOJI【こうじ】",
      "#008 DATE【デーツ】",
      "#074 LA・FRANCE【ラ・フランス】",
      "FaRM TO YOU DDH Hazy IPA",
      "FaRM TO YOU DDH IPA",
      "Small World",
      "あわぢびーる",
      "ホップガーデンブルワリー",
      "三浦ブルワリー",
      "八ヶ岳ビールタッチダウン",
      "六甲ビール",
      "六甲ビール WEST COAST SESSION",
      "大山Gビール",
      "大沼ビール",
    ]);
  });

  it("全角の英数字と半角のカタカナは、ふつうの字として読む。アクセントは、ないものとして読む", () => {
    expectOrder(["ＡＢＣ", "abd", "エール 1", "ｴｰﾙ ２", "ｶﾞｰｽﾞ", "カール"]);
    expectOrder(["Kolm", "Köln", "Kolo"]);
  });

  it("骨組みが同じなら、濁点なし → 濁点 → 半濁点。かなの種類より先に、これで決める", () => {
    expectOrder(["ハス", "バス", "パス"]);
    expectOrder(["コールド", "ごーるど"]);
    expectOrder(["Kolsch", "Kölsch"]);
  });

  it("それも同じなら、もとの名前の文字コードの順", () => {
    expectOrder(["IPA", "ipa", "ＩＰＡ"]);
    expectOrder(["えーる", "エール"]);
    expectOrder(["ヘイジーA", "ヘイジー IPA", "ヘイジーIPA"]);
  });

  it("同じ名前どうしは、渡された順のまま。渡した配列は変えない", () => {
    const rows = [
      { id: 3, name: "ラガー" },
      { id: 2, name: "エール" },
      { id: 1, name: "エール" },
    ];
    expect(sortByName(rows).map((row) => row.id)).toEqual([2, 1, 3]);
    expect(rows.map((row) => row.id)).toEqual([3, 2, 1]);
  });
});

describe("1 ページ分の番号", () => {
  const rows = Array.from({ length: 65 }, (_, index) => ({ id: 100 - index }));

  it("並びの順のまま、そのページの分を取り出す", () => {
    expect(pageIds(rows, 1)).toHaveLength(30);
    expect(pageIds(rows, 1).slice(0, 3)).toEqual([100, 99, 98]);
    expect(pageIds(rows, 2)[0]).toBe(70);
    expect(pageIds(rows, 3)).toEqual([40, 39, 38, 37, 36]);
  });

  it("最後のページより先は、空", () => {
    expect(pageIds(rows, 4)).toEqual([]);
    expect(pageIds([], 1)).toEqual([]);
  });

  it("1 ページの件数を変えられる", () => {
    expect(pageIds(rows, 1, 12)).toHaveLength(12);
    expect(pageIds(rows, 6, 12)).toEqual([40, 39, 38, 37, 36]);
  });
});

describe("番号の並びの順にする", () => {
  it("読み直した行を、番号の並びの順にする。読めなかった番号は飛ばす", () => {
    const rows = [
      { id: 1, name: "一" },
      { id: 2, name: "二" },
      { id: 3, name: "三" },
    ];
    expect(inOrderOf([3, 1, 2], rows).map((row) => row.name)).toEqual(["三", "一", "二"]);
    expect(inOrderOf([2, 9, 1], rows).map((row) => row.name)).toEqual(["二", "一"]);
    expect(inOrderOf([], rows)).toEqual([]);
  });
});

describe("似た名前を見つけるキー", () => {
  const similar = (a: string, b: string) => similarityKey(a) === similarityKey(b);

  it("全角と半角、大文字と小文字、かなの種類、小さい字、長音の書き方、空白と記号の違いは、同じ名前として扱う", () => {
    expect(similar("Brewlab.108", "BREWLAB 108")).toBe(true);
    expect(similar("ＩＰＡ", "ipa")).toBe(true);
    expect(similar("ペールエール", "ぺーるえーる")).toBe(true);
    expect(similar("ペールエール", "ペエルエエル")).toBe(true);
    expect(similar("シャルドネ", "シヤルドネ")).toBe(true);
    expect(similar("よなよな・エール", "よなよなエール")).toBe(true);
  });

  it("濁点・半濁点の違い、字の違い、数字の違いは、別の名前", () => {
    expect(similar("ポーター", "ボーダー")).toBe(false);
    expect(similar("ハート", "バード")).toBe(false);
    expect(similar("IPA no.1", "IPA no.2")).toBe(false);
    expect(similar("ペールエール", "ペールエールズ")).toBe(false);
  });
});

describe("読みのある名前", () => {
  const names = (rows: Array<{ name: string; nameKana?: string | null }>) => sortByName(rows).map((row) => row.name);

  it("読みがあれば、読みで並べる（漢字の名前が、かなの所に来る）。読みのない漢字の名前は、最後のまま", () => {
    expect(
      names([
        { name: "やま醸造" },
        { name: "伊勢角屋麦酒", nameKana: "いせかどやびーる" },
        { name: "麦雑穀工房", nameKana: null },
        { name: "うみ醸造" },
        { name: "箕面ビール", nameKana: "みのおびーる" },
      ]),
    ).toEqual(["伊勢角屋麦酒", "うみ醸造", "箕面ビール", "やま醸造", "麦雑穀工房"]);
  });

  it("英数字で始まる名前は、読みがあっても、名前のまま並べる（見えている字の所に来る）", () => {
    expect(
      names([
        { name: "ぶどう園ビール" },
        { name: "Brewlab.108", nameKana: "ぶるーらぼいちまるはち" },
        { name: "あかビール" },
        { name: "#006 KOJI【こうじ】", nameKana: "こうじ" },
        { name: "ＣＯＥＤＯ 瑠璃", nameKana: "こえどるり" },
      ]),
    ).toEqual(["#006 KOJI【こうじ】", "Brewlab.108", "ＣＯＥＤＯ 瑠璃", "あかビール", "ぶどう園ビール"]);
  });

  it("読みの中の長音と濁点も、名前と同じ決まりで読む", () => {
    expect(
      names([
        { name: "王", nameKana: "おう" },
        { name: "大", nameKana: "おお" },
        { name: "オートミール" },
        { name: "尾", nameKana: "お" },
      ]),
    ).toEqual(["尾", "王", "大", "オートミール"]);
    // 読みが同じなら、もとの名前の文字コードの順
    expect(sortKey("神", "かみ") < sortKey("紙", "かみ")).toBe(true);
    expect(sortKey("紙", "かみ") < sortKey("髪", "かみ")).toBe(true);
  });

  it("読みが空なら、ないのと同じ", () => {
    expect(sortKey("伊勢", "")).toBe(sortKey("伊勢"));
    expect(sortKey("伊勢", null)).toBe(sortKey("伊勢"));
  });
});

describe("かなの種類をそろえる", () => {
  it("カタカナを、ひらがなにする。ほかの字は、そのまま", () => {
    expect(kanaToHiragana("ブルーラボ 108 エール")).toBe("ぶるーらぼ 108 えーる");
    expect(kanaToHiragana("ヴァイツェン")).toBe("ゔぁいつぇん");
    expect(kanaToHiragana("伊勢角屋 ISEKADO")).toBe("伊勢角屋 ISEKADO");
  });

  it("ひらがなを、カタカナにする。ほかの字は、そのまま", () => {
    expect(kanaToKatakana("ぺーるえーる")).toBe("ペールエール");
    expect(kanaToKatakana("ゔぁいつぇん 春 IPA")).toBe("ヴァイツェン 春 IPA");
  });
});

describe("並びの、次から", () => {
  const rows = [{ id: 5 }, { id: 2 }, { id: 9 }, { id: 1 }];

  it("その番号の次から並べ、終わりまで行ったら頭に戻る。その番号のものは入れない", () => {
    expect(followingOf(rows, 2)).toEqual([{ id: 9 }, { id: 1 }, { id: 5 }]);
    expect(followingOf(rows, 5)).toEqual([{ id: 2 }, { id: 9 }, { id: 1 }]);
    expect(followingOf(rows, 1)).toEqual([{ id: 5 }, { id: 2 }, { id: 9 }]);
    expect(followingOf([{ id: 5 }], 5)).toEqual([]);
  });

  it("その番号がなければ、そのまま", () => {
    expect(followingOf(rows, 7)).toEqual(rows);
  });
});
