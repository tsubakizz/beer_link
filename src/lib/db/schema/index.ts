// テーブルの定義。ここが「いまの形」の正で、マイグレーション（migrations/）はここから機械的に作る（dip db generate）。
// 表を足したら、ファイルを作って、ここから出す。

export * from "#/lib/db/schema/prefectures.ts";
