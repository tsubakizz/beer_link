-- 表を消す文を確かめた：beer_styles を作り直す。D1 では、古い表を消すと、ON DELETE cascade で参照している別名と関係の行も消えるので、先に退避して、あとで戻す（下の __keep_ の文は、手で足した）
CREATE TABLE `__keep_beer_style_other_names` AS SELECT * FROM `beer_style_other_names`;--> statement-breakpoint
CREATE TABLE `__keep_beer_style_relations` AS SELECT * FROM `beer_style_relations`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_beer_styles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`short_description` text,
	`description` text,
	`bitterness` integer,
	`sweetness` integer,
	`body` integer,
	`aroma` integer,
	`sourness` integer,
	`history` text,
	`origin` text,
	`abv_min` real,
	`abv_max` real,
	`ibu_min` integer,
	`ibu_max` integer,
	`srm_min` integer,
	`srm_max` integer,
	`serving_temp_min` integer,
	`serving_temp_max` integer,
	`status` text DEFAULT 'approved' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "beer_styles_short_description_check" CHECK("__new_beer_styles"."short_description" IS NULL OR length("__new_beer_styles"."short_description") <= 100),
	CONSTRAINT "beer_styles_bitterness_check" CHECK("__new_beer_styles"."bitterness" IS NULL OR "__new_beer_styles"."bitterness" BETWEEN 0 AND 5),
	CONSTRAINT "beer_styles_sweetness_check" CHECK("__new_beer_styles"."sweetness" IS NULL OR "__new_beer_styles"."sweetness" BETWEEN 0 AND 5),
	CONSTRAINT "beer_styles_body_check" CHECK("__new_beer_styles"."body" IS NULL OR "__new_beer_styles"."body" BETWEEN 0 AND 5),
	CONSTRAINT "beer_styles_aroma_check" CHECK("__new_beer_styles"."aroma" IS NULL OR "__new_beer_styles"."aroma" BETWEEN 0 AND 5),
	CONSTRAINT "beer_styles_sourness_check" CHECK("__new_beer_styles"."sourness" IS NULL OR "__new_beer_styles"."sourness" BETWEEN 0 AND 5),
	CONSTRAINT "beer_styles_status_check" CHECK("__new_beer_styles"."status" IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
INSERT INTO `__new_beer_styles`("id", "name", "short_description", "description", "bitterness", "sweetness", "body", "aroma", "sourness", "history", "origin", "abv_min", "abv_max", "ibu_min", "ibu_max", "srm_min", "srm_max", "serving_temp_min", "serving_temp_max", "status", "created_at", "updated_at") SELECT "id", "name", "short_description", "description", "bitterness", "sweetness", "body", "aroma", "sourness", "history", "origin", "abv_min", "abv_max", "ibu_min", "ibu_max", "srm_min", "srm_max", "serving_temp_min", "serving_temp_max", "status", "created_at", "updated_at" FROM `beer_styles`;--> statement-breakpoint
DROP TABLE `beer_styles`;--> statement-breakpoint
ALTER TABLE `__new_beer_styles` RENAME TO `beer_styles`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `beer_styles_name_unique` ON `beer_styles` (`name`);--> statement-breakpoint
INSERT OR IGNORE INTO `beer_style_other_names` SELECT * FROM `__keep_beer_style_other_names`;--> statement-breakpoint
INSERT OR IGNORE INTO `beer_style_relations` SELECT * FROM `__keep_beer_style_relations`;--> statement-breakpoint
DROP TABLE `__keep_beer_style_other_names`;--> statement-breakpoint
DROP TABLE `__keep_beer_style_relations`;
