-- 表を消す文を確かめた：breweries と beers を作り直す（制約を足すため）。どちらも、参照元（ビール、レビュー、お気に入り）に cascade はないので、行は消えない。ただし D1 では、参照している行があると、drizzle-kit の並び（新しい表を作る → 写す → 古い表を消す → 名前を変える）は、古い表を消す所で外部キーの違反になって止まる。D1 で通る並び（退避 → 消す → 同じ名前で作る → 戻す。外部キーの確かめは、まとまりの終わりまで待たせる）に、手で書き直した。番号の続き（sqlite_sequence）も戻す。表の定義は、drizzle-kit が作ったもの（__new_ の付いた名前を、元の名前に変えただけ）。データの入った D1 に当てるテストは tests/worker/schema.test.ts
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
CREATE TABLE `__keep_breweries` AS SELECT * FROM `breweries`;--> statement-breakpoint
CREATE TABLE `__keep_breweries_seq` AS SELECT `name`, `seq` FROM `sqlite_sequence` WHERE `name` = 'breweries';--> statement-breakpoint
DROP TABLE `breweries`;--> statement-breakpoint
CREATE TABLE `breweries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`name_kana` text,
	`name_en` text,
	`short_description` text,
	`description` text,
	`prefecture_id` integer,
	`address` text,
	`latitude` real,
	`longitude` real,
	`founded_year` integer,
	`operating_status` text DEFAULT 'open' NOT NULL,
	`website_url` text,
	`x_url` text,
	`instagram_url` text,
	`facebook_url` text,
	`image_key` text,
	`image_permission` text,
	`official_shop_url` text,
	`amazon_url` text,
	`rakuten_url` text,
	`other_shop_url` text,
	`status` text DEFAULT 'approved' NOT NULL,
	`submitted_by` text,
	`import_key` text,
	`sources` text,
	`verified_on` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`prefecture_id`) REFERENCES `prefectures`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`submitted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "breweries_short_description_check" CHECK("breweries"."short_description" IS NULL OR length("breweries"."short_description") <= 100),
	CONSTRAINT "breweries_status_check" CHECK("breweries"."status" IN ('pending', 'approved', 'rejected')),
	CONSTRAINT "breweries_operating_status_check" CHECK("breweries"."operating_status" IN ('open', 'closed')),
	CONSTRAINT "breweries_founded_year_check" CHECK("breweries"."founded_year" IS NULL OR "breweries"."founded_year" BETWEEN 1000 AND 2100),
	CONSTRAINT "breweries_latitude_check" CHECK("breweries"."latitude" IS NULL OR "breweries"."latitude" BETWEEN -90 AND 90),
	CONSTRAINT "breweries_longitude_check" CHECK("breweries"."longitude" IS NULL OR "breweries"."longitude" BETWEEN -180 AND 180),
	CONSTRAINT "breweries_sources_check" CHECK("breweries"."sources" IS NULL OR json_valid("breweries"."sources"))
);
--> statement-breakpoint
INSERT INTO `breweries`("id", "name", "name_kana", "name_en", "short_description", "description", "prefecture_id", "address", "latitude", "longitude", "founded_year", "operating_status", "website_url", "x_url", "instagram_url", "facebook_url", "image_key", "image_permission", "official_shop_url", "amazon_url", "rakuten_url", "other_shop_url", "status", "submitted_by", "import_key", "sources", "verified_on", "created_at", "updated_at") SELECT "id", "name", "name_kana", "name_en", "short_description", "description", "prefecture_id", "address", "latitude", "longitude", "founded_year", "operating_status", "website_url", "x_url", "instagram_url", "facebook_url", "image_key", "image_permission", "official_shop_url", "amazon_url", "rakuten_url", "other_shop_url", "status", "submitted_by", "import_key", "sources", "verified_on", "created_at", "updated_at" FROM `__keep_breweries`;--> statement-breakpoint
DELETE FROM `sqlite_sequence` WHERE `name` = 'breweries';--> statement-breakpoint
INSERT INTO `sqlite_sequence` (`name`, `seq`) SELECT `name`, `seq` FROM `__keep_breweries_seq`;--> statement-breakpoint
DROP TABLE `__keep_breweries`;--> statement-breakpoint
DROP TABLE `__keep_breweries_seq`;--> statement-breakpoint
CREATE UNIQUE INDEX `breweries_name_unique` ON `breweries` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `breweries_import_key_unique` ON `breweries` (`import_key`);--> statement-breakpoint
CREATE INDEX `breweries_prefecture_id_idx` ON `breweries` (`prefecture_id`);--> statement-breakpoint
CREATE TABLE `__keep_beers` AS SELECT * FROM `beers`;--> statement-breakpoint
CREATE TABLE `__keep_beers_seq` AS SELECT `name`, `seq` FROM `sqlite_sequence` WHERE `name` = 'beers';--> statement-breakpoint
DROP TABLE `beers`;--> statement-breakpoint
CREATE TABLE `beers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`name_kana` text,
	`name_en` text,
	`short_description` text,
	`description` text,
	`brewery_id` integer NOT NULL,
	`style_id` integer,
	`custom_style_text` text,
	`abv` real,
	`ibu` integer,
	`availability` text,
	`jan_code` text,
	`image_key` text,
	`amazon_url` text,
	`rakuten_url` text,
	`official_url` text,
	`other_shop_url` text,
	`status` text DEFAULT 'approved' NOT NULL,
	`submitted_by` text,
	`import_key` text,
	`sources` text,
	`verified_on` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`brewery_id`) REFERENCES `breweries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`style_id`) REFERENCES `beer_styles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`submitted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "beers_short_description_check" CHECK("beers"."short_description" IS NULL OR length("beers"."short_description") <= 100),
	CONSTRAINT "beers_custom_style_text_check" CHECK("beers"."custom_style_text" IS NULL OR length("beers"."custom_style_text") <= 100),
	CONSTRAINT "beers_status_check" CHECK("beers"."status" IN ('pending', 'approved', 'rejected')),
	CONSTRAINT "beers_availability_check" CHECK("beers"."availability" IS NULL OR "beers"."availability" IN ('regular', 'seasonal', 'limited', 'discontinued')),
	CONSTRAINT "beers_jan_code_check" CHECK("beers"."jan_code" IS NULL OR (length("beers"."jan_code") IN (8, 13) AND "beers"."jan_code" NOT GLOB '*[^0-9]*')),
	CONSTRAINT "beers_sources_check" CHECK("beers"."sources" IS NULL OR json_valid("beers"."sources"))
);
--> statement-breakpoint
INSERT INTO `beers`("id", "name", "name_kana", "name_en", "short_description", "description", "brewery_id", "style_id", "custom_style_text", "abv", "ibu", "availability", "jan_code", "image_key", "amazon_url", "rakuten_url", "official_url", "other_shop_url", "status", "submitted_by", "import_key", "sources", "verified_on", "created_at", "updated_at") SELECT "id", "name", "name_kana", "name_en", "short_description", "description", "brewery_id", "style_id", "custom_style_text", "abv", "ibu", "availability", "jan_code", "image_key", "amazon_url", "rakuten_url", "official_url", "other_shop_url", "status", "submitted_by", "import_key", "sources", "verified_on", "created_at", "updated_at" FROM `__keep_beers`;--> statement-breakpoint
DELETE FROM `sqlite_sequence` WHERE `name` = 'beers';--> statement-breakpoint
INSERT INTO `sqlite_sequence` (`name`, `seq`) SELECT `name`, `seq` FROM `__keep_beers_seq`;--> statement-breakpoint
DROP TABLE `__keep_beers`;--> statement-breakpoint
DROP TABLE `__keep_beers_seq`;--> statement-breakpoint
CREATE UNIQUE INDEX `beers_import_key_unique` ON `beers` (`import_key`);--> statement-breakpoint
CREATE INDEX `beers_style_id_idx` ON `beers` (`style_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `beers_brewery_id_name_unique` ON `beers` (`brewery_id`,`name`);
