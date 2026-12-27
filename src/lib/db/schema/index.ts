// テーブルの定義。ここが「いまの形」の正で、マイグレーション（migrations/）はここから機械的に作る（dip db generate）。
// 表を足したら、ファイルを作って、ここから出す。

export * from "#/lib/db/schema/columns.ts";
export * from "#/lib/db/schema/prefectures.ts";
export * from "#/lib/db/schema/users.ts";
export * from "#/lib/db/schema/auth.ts";
export * from "#/lib/db/schema/beer-styles.ts";
export * from "#/lib/db/schema/breweries.ts";
export * from "#/lib/db/schema/beers.ts";
export * from "#/lib/db/schema/reviews.ts";
export * from "#/lib/db/schema/contacts.ts";
