PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_item_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icon_url` text,
	`value_multiplier_bp` integer DEFAULT 10000 NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "item_categories_multiplier_ck" CHECK("__new_item_categories"."value_multiplier_bp" BETWEEN 1000 AND 50000)
);
--> statement-breakpoint
-- Hand-fixed: drizzle-kit copied value_multiplier_bp, which the old table doesn't have. It takes its default (×1),
-- then the seeded sample categories get their starting multipliers (same as src/server/db/seed.ts).
INSERT INTO `__new_item_categories`("id", "name", "icon_url", "created_at") SELECT "id", "name", "icon_url", "created_at" FROM `item_categories`;--> statement-breakpoint
DROP TABLE `item_categories`;--> statement-breakpoint
ALTER TABLE `__new_item_categories` RENAME TO `item_categories`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
-- Hand-fixed: drizzle-kit quoted the expression as a column name; written as in 0004.
CREATE UNIQUE INDEX `item_categories_name_uq` ON `item_categories` (lower("name"));--> statement-breakpoint
UPDATE `item_categories` SET `value_multiplier_bp` = CASE lower(`name`)
	WHEN 'food' THEN 6000
	WHEN 'jewelry' THEN 15000
	WHEN 'household goods' THEN 9000
	WHEN 'electronics' THEN 12000
	ELSE `value_multiplier_bp` END;
