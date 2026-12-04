CREATE TABLE `census_reading_sheep` (
	`reading_id` integer NOT NULL,
	`sheep_id` integer NOT NULL,
	PRIMARY KEY(`reading_id`, `sheep_id`),
	FOREIGN KEY (`reading_id`) REFERENCES `census_readings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sheep_id`) REFERENCES `sheep`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `census_reading_sheep_sheep_idx` ON `census_reading_sheep` (`sheep_id`);--> statement-breakpoint
CREATE TABLE `census_readings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`file_name` text NOT NULL,
	`total_read` integer NOT NULL,
	`new_count` integer NOT NULL,
	`confirmed_count` integer NOT NULL,
	`removed_read_count` integer NOT NULL,
	`not_read_count` integer NOT NULL,
	`error_count` integer NOT NULL,
	`duplicate_count` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `census_readings_date_idx` ON `census_readings` (`date`);--> statement-breakpoint
CREATE TABLE `sheep` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`electronic_code` text NOT NULL,
	`country_code` text NOT NULL,
	`national_number` text NOT NULL,
	`visual_code` text NOT NULL,
	`sex` text DEFAULT 'unknown' NOT NULL,
	`breed` text,
	`birth_date` text,
	`group_name` text,
	`dam_id` integer,
	`sire_id` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`registered_at` text NOT NULL,
	`registration_origin` text NOT NULL,
	`removed_at` text,
	`removal_cause` text,
	`last_read_at` text,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`dam_id`) REFERENCES `sheep`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`sire_id`) REFERENCES `sheep`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sheep_electronic_code_unique` ON `sheep` (`electronic_code`);--> statement-breakpoint
CREATE INDEX `sheep_status_idx` ON `sheep` (`status`);