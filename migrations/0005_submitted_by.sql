ALTER TABLE `beer_styles` ADD `submitted_by` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `breweries` ADD `submitted_by` text REFERENCES users(id);