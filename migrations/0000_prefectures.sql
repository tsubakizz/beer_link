CREATE TABLE `prefectures` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prefectures_name_unique` ON `prefectures` (`name`);