CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`display_name` text,
	`bio` text,
	`profile_image_key` text,
	`role` text DEFAULT 'user' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "users_role_check" CHECK("users"."role" IN ('user', 'admin'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `beer_style_other_names` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`style_id` integer NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`style_id`) REFERENCES `beer_styles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `beer_style_other_names_style_id_idx` ON `beer_style_other_names` (`style_id`);--> statement-breakpoint
CREATE TABLE `beer_style_relations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`style_id` integer NOT NULL,
	`related_style_id` integer NOT NULL,
	`relation_type` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`style_id`) REFERENCES `beer_styles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`related_style_id`) REFERENCES `beer_styles`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "beer_style_relations_type_check" CHECK("beer_style_relations"."relation_type" IN (1, 2, 3))
);
--> statement-breakpoint
CREATE INDEX `beer_style_relations_style_id_idx` ON `beer_style_relations` (`style_id`);--> statement-breakpoint
CREATE INDEX `beer_style_relations_related_style_id_idx` ON `beer_style_relations` (`related_style_id`);--> statement-breakpoint
CREATE TABLE `beer_styles` (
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
	CONSTRAINT "beer_styles_short_description_check" CHECK("beer_styles"."short_description" IS NULL OR length("beer_styles"."short_description") <= 100),
	CONSTRAINT "beer_styles_bitterness_check" CHECK("beer_styles"."bitterness" IS NULL OR "beer_styles"."bitterness" BETWEEN 1 AND 5),
	CONSTRAINT "beer_styles_sweetness_check" CHECK("beer_styles"."sweetness" IS NULL OR "beer_styles"."sweetness" BETWEEN 1 AND 5),
	CONSTRAINT "beer_styles_body_check" CHECK("beer_styles"."body" IS NULL OR "beer_styles"."body" BETWEEN 1 AND 5),
	CONSTRAINT "beer_styles_aroma_check" CHECK("beer_styles"."aroma" IS NULL OR "beer_styles"."aroma" BETWEEN 1 AND 5),
	CONSTRAINT "beer_styles_sourness_check" CHECK("beer_styles"."sourness" IS NULL OR "beer_styles"."sourness" BETWEEN 1 AND 5),
	CONSTRAINT "beer_styles_status_check" CHECK("beer_styles"."status" IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `beer_styles_name_unique` ON `beer_styles` (`name`);--> statement-breakpoint
CREATE TABLE `breweries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`short_description` text,
	`description` text,
	`prefecture_id` integer,
	`address` text,
	`website_url` text,
	`image_key` text,
	`official_shop_url` text,
	`amazon_url` text,
	`rakuten_url` text,
	`other_shop_url` text,
	`status` text DEFAULT 'approved' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`prefecture_id`) REFERENCES `prefectures`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "breweries_short_description_check" CHECK("breweries"."short_description" IS NULL OR length("breweries"."short_description") <= 100),
	CONSTRAINT "breweries_status_check" CHECK("breweries"."status" IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `breweries_name_unique` ON `breweries` (`name`);--> statement-breakpoint
CREATE INDEX `breweries_prefecture_id_idx` ON `breweries` (`prefecture_id`);--> statement-breakpoint
CREATE TABLE `beers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`short_description` text,
	`description` text,
	`brewery_id` integer NOT NULL,
	`style_id` integer,
	`custom_style_text` text,
	`abv` real,
	`ibu` integer,
	`image_key` text,
	`amazon_url` text,
	`rakuten_url` text,
	`official_url` text,
	`other_shop_url` text,
	`status` text DEFAULT 'approved' NOT NULL,
	`submitted_by` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`brewery_id`) REFERENCES `breweries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`style_id`) REFERENCES `beer_styles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`submitted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "beers_short_description_check" CHECK("beers"."short_description" IS NULL OR length("beers"."short_description") <= 100),
	CONSTRAINT "beers_custom_style_text_check" CHECK("beers"."custom_style_text" IS NULL OR length("beers"."custom_style_text") <= 100),
	CONSTRAINT "beers_status_check" CHECK("beers"."status" IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX `beers_style_id_idx` ON `beers` (`style_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `beers_brewery_id_name_unique` ON `beers` (`brewery_id`,`name`);--> statement-breakpoint
CREATE TABLE `beer_favorites` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`beer_id` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`beer_id`) REFERENCES `beers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `beer_favorites_beer_id_idx` ON `beer_favorites` (`beer_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `beer_favorites_user_id_beer_id_unique` ON `beer_favorites` (`user_id`,`beer_id`);--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`beer_id` integer NOT NULL,
	`rating` integer NOT NULL,
	`bitterness` integer,
	`sweetness` integer,
	`body` integer,
	`aroma` integer,
	`sourness` integer,
	`comment` text,
	`image_key` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`beer_id`) REFERENCES `beers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "reviews_rating_check" CHECK("reviews"."rating" BETWEEN 1 AND 5),
	CONSTRAINT "reviews_bitterness_check" CHECK("reviews"."bitterness" IS NULL OR "reviews"."bitterness" BETWEEN 1 AND 5),
	CONSTRAINT "reviews_sweetness_check" CHECK("reviews"."sweetness" IS NULL OR "reviews"."sweetness" BETWEEN 1 AND 5),
	CONSTRAINT "reviews_body_check" CHECK("reviews"."body" IS NULL OR "reviews"."body" BETWEEN 1 AND 5),
	CONSTRAINT "reviews_aroma_check" CHECK("reviews"."aroma" IS NULL OR "reviews"."aroma" BETWEEN 1 AND 5),
	CONSTRAINT "reviews_sourness_check" CHECK("reviews"."sourness" IS NULL OR "reviews"."sourness" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE INDEX `reviews_beer_id_idx` ON `reviews` (`beer_id`);--> statement-breakpoint
CREATE INDEX `reviews_user_id_idx` ON `reviews` (`user_id`);--> statement-breakpoint
CREATE TABLE `beer_style_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`submitted_by` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`admin_note` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`submitted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "beer_style_requests_status_check" CHECK("beer_style_requests"."status" IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`subject` text NOT NULL,
	`message` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`submitted_by` text,
	`admin_note` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`submitted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "contacts_status_check" CHECK("contacts"."status" IN ('pending', 'read', 'replied', 'closed'))
);
