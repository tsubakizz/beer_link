ALTER TABLE `breweries` ADD `name_kana` text;--> statement-breakpoint
ALTER TABLE `breweries` ADD `name_en` text;--> statement-breakpoint
ALTER TABLE `breweries` ADD `latitude` real;--> statement-breakpoint
ALTER TABLE `breweries` ADD `longitude` real;--> statement-breakpoint
ALTER TABLE `breweries` ADD `founded_year` integer;--> statement-breakpoint
ALTER TABLE `breweries` ADD `operating_status` text DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE `breweries` ADD `x_url` text;--> statement-breakpoint
ALTER TABLE `breweries` ADD `instagram_url` text;--> statement-breakpoint
ALTER TABLE `breweries` ADD `facebook_url` text;--> statement-breakpoint
ALTER TABLE `breweries` ADD `image_permission` text;--> statement-breakpoint
ALTER TABLE `breweries` ADD `import_key` text;--> statement-breakpoint
ALTER TABLE `breweries` ADD `sources` text;--> statement-breakpoint
ALTER TABLE `breweries` ADD `verified_on` text;--> statement-breakpoint
CREATE UNIQUE INDEX `breweries_import_key_unique` ON `breweries` (`import_key`);--> statement-breakpoint
ALTER TABLE `beers` ADD `name_kana` text;--> statement-breakpoint
ALTER TABLE `beers` ADD `name_en` text;--> statement-breakpoint
ALTER TABLE `beers` ADD `availability` text;--> statement-breakpoint
ALTER TABLE `beers` ADD `jan_code` text;--> statement-breakpoint
ALTER TABLE `beers` ADD `import_key` text;--> statement-breakpoint
ALTER TABLE `beers` ADD `sources` text;--> statement-breakpoint
ALTER TABLE `beers` ADD `verified_on` text;--> statement-breakpoint
CREATE UNIQUE INDEX `beers_import_key_unique` ON `beers` (`import_key`);