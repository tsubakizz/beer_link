// scripts/ から D1 を読み書きする道具（src/lib/d1-cli.ts）のうち、通信しない所。

import { describe, expect, it } from "vitest";
import { readStage, rowsOfRawResult } from "#/lib/d1-cli.ts";
import { mergeSources } from "#/lib/db/data-import.ts";

describe("どの D1 を指すか", () => {
  it("何も付けなければ手元。--staging・--production で、検証用・本番", () => {
    expect(readStage(["import", "--dry-run"])).toEqual({ stage: "local", rest: ["import", "--dry-run"] });
    expect(readStage(["import", "--staging", "--dry-run"])).toEqual({ stage: "staging", rest: ["import", "--dry-run"] });
    expect(readStage(["--production", "migrate"])).toEqual({ stage: "production", rest: ["migrate"] });
  });

  it("両方は付けられない", () => {
    expect(() => readStage(["migrate", "--staging", "--production"])).toThrow("どちらか 1 つだけ");
  });
});

describe("cf d1 raw の結果を読む", () => {
  it("列の名前の並びと、値の並びに分かれた形", () => {
    const output = JSON.stringify(
      [{ success: true, results: { columns: ["id", "name", "importKey"], rows: [[1, "A 醸造", null], [2, "B 醸造", "b"]] }, meta: { changes: 0 } }],
      null,
      2,
    );
    expect(rowsOfRawResult(output)).toEqual([
      { id: 1, name: "A 醸造", importKey: null },
      { id: 2, name: "B 醸造", importKey: "b" },
    ]);
  });

  it("行が、列の名前 → 値の形", () => {
    expect(rowsOfRawResult(JSON.stringify([{ success: true, results: [{ id: 1, name: "A 醸造" }] }]))).toEqual([{ id: 1, name: "A 醸造" }]);
  });

  it("1 行もないとき", () => {
    expect(rowsOfRawResult(JSON.stringify([{ success: true, results: { columns: ["id"], rows: [] } }]))).toEqual([]);
  });

  it("読めない結果は、黙って空にせずに、止める", () => {
    expect(() => rowsOfRawResult("Error: not logged in")).toThrow("cf d1 raw の結果を読めない");
    expect(() => rowsOfRawResult(JSON.stringify({ error: { message: "no such table" } }))).toThrow("cf d1 raw の結果に、行がない");
  });
});

describe("出典を合わせる", () => {
  const about = { url: "https://example.com/about", fetched: "2026-12-01" };
  const beers = { url: "https://example.com/beers", fetched: "2026-12-27", note: "度数" };

  it("いまあるものは残して、ないものを後ろに足す", () => {
    expect(mergeSources([about], [beers])).toEqual([about, beers]);
    expect(mergeSources([], [about, beers])).toEqual([about, beers]);
    expect(mergeSources([about, beers], [])).toEqual([about, beers]);
  });

  it("同じ URL は、ファイルのものにする（場所は変えない）", () => {
    const newer = { url: about.url, fetched: "2026-12-28", note: "見直した" };
    expect(mergeSources([about, beers], [newer])).toEqual([newer, beers]);
  });

  it("同じ中身なら、何度合わせても同じ（項目の並びもそろえる）", () => {
    const stored = [{ note: "度数", fetched: "2026-12-27", url: "https://example.com/beers" }];
    expect(JSON.stringify(mergeSources(stored, [beers]))).toBe(JSON.stringify([beers]));
    expect(JSON.stringify(mergeSources(mergeSources([about], [beers]), [beers]))).toBe(JSON.stringify([about, beers]));
  });
});
