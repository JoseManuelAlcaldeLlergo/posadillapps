PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_farm_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`farm_code` text,
	`name` text,
	`holder_name` text,
	`holder_tax_id` text,
	`address` text,
	`municipality` text,
	`province` text,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "farm_settings_single_row" CHECK("id" = 1)
);
--> statement-breakpoint
INSERT INTO `__new_farm_settings`("id", "farm_code", "updated_at") SELECT "id", "farm_code", "updated_at" FROM `farm_settings`;--> statement-breakpoint
DROP TABLE `farm_settings`;--> statement-breakpoint
ALTER TABLE `__new_farm_settings` RENAME TO `farm_settings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;