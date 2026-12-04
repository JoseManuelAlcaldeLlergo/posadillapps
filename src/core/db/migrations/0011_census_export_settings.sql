CREATE TABLE `census_export_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`operator_code` text,
	`species_code` text DEFAULT '04' NOT NULL,
	`species_id` text DEFAULT '3' NOT NULL,
	`breed_code` text DEFAULT '1' NOT NULL,
	`identification_type` text DEFAULT '02' NOT NULL,
	`default_birth_date` text,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "census_export_settings_single_row" CHECK("census_export_settings"."id" = 1)
);
