CREATE TABLE `item_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icon_url` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_categories_name_uq` ON `item_categories` (lower("name"));--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_item_definitions` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category_id` text NOT NULL,
	`image_url` text,
	FOREIGN KEY (`category_id`) REFERENCES `item_categories`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
-- Hand-edited: drizzle-kit copied a "category_id" column that the old table does not have.
-- Categories moved from a fixed enum to the item_categories table; existing catalog items are dropped
-- instead of converted (agreed with the project owner). Run `bun run db:seed` to refill categories and items.
-- Boxes reference catalog items, so saved boxes are dropped too (there were none at this point).
DELETE FROM `box_items`;--> statement-breakpoint
DELETE FROM `mystery_boxes`;--> statement-breakpoint
DROP TABLE `item_definitions`;--> statement-breakpoint
ALTER TABLE `__new_item_definitions` RENAME TO `item_definitions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `item_definitions_category_idx` ON `item_definitions` (`category_id`);