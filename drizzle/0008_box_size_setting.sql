CREATE TABLE `box_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "box_settings_single_row_ck" CHECK("box_settings"."id" = 1),
	CONSTRAINT "box_settings_size_ck" CHECK("box_settings"."width" BETWEEN 8 AND 24
        AND "box_settings"."height" BETWEEN 8 AND 24)
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_box_items` (
	`id` text PRIMARY KEY NOT NULL,
	`box_id` text NOT NULL,
	`item_definition_id` text NOT NULL,
	`rarity` text NOT NULL,
	`x` integer NOT NULL,
	`y` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`value` integer NOT NULL,
	FOREIGN KEY (`box_id`) REFERENCES `mystery_boxes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_definition_id`) REFERENCES `item_definitions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "box_items_rarity_ck" CHECK("__new_box_items"."rarity" IN ('C', 'B', 'A', 'S', 'Z')),
	CONSTRAINT "box_items_bounds_ck" CHECK("__new_box_items"."x" >= 0 AND "__new_box_items"."y" >= 0
        AND "__new_box_items"."width" BETWEEN 1 AND 4
        AND "__new_box_items"."height" BETWEEN 1 AND 4
        AND "__new_box_items"."x" + "__new_box_items"."width" <= 24
        AND "__new_box_items"."y" + "__new_box_items"."height" <= 24),
	CONSTRAINT "box_items_value_ck" CHECK("__new_box_items"."value" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_box_items`("id", "box_id", "item_definition_id", "rarity", "x", "y", "width", "height", "value") SELECT "id", "box_id", "item_definition_id", "rarity", "x", "y", "width", "height", "value" FROM `box_items`;--> statement-breakpoint
DROP TABLE `box_items`;--> statement-breakpoint
ALTER TABLE `__new_box_items` RENAME TO `box_items`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `box_items_box_idx` ON `box_items` (`box_id`);--> statement-breakpoint
CREATE TABLE `__new_mystery_boxes` (
	`id` text PRIMARY KEY NOT NULL,
	`game_id` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`cash_ratio_bp` integer DEFAULT 0 NOT NULL,
	`total_item_value` integer NOT NULL,
	`cash_value` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "mystery_boxes_cash_ratio_ck" CHECK("__new_mystery_boxes"."cash_ratio_bp" = 0 OR "__new_mystery_boxes"."cash_ratio_bp" BETWEEN 100 AND 4000),
	CONSTRAINT "mystery_boxes_values_ck" CHECK("__new_mystery_boxes"."total_item_value" >= 0 AND "__new_mystery_boxes"."cash_value" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_mystery_boxes`("id", "game_id", "width", "height", "cash_ratio_bp", "total_item_value", "cash_value", "created_at") SELECT "id", "game_id", "width", "height", "cash_ratio_bp", "total_item_value", "cash_value", "created_at" FROM `mystery_boxes`;--> statement-breakpoint
DROP TABLE `mystery_boxes`;--> statement-breakpoint
ALTER TABLE `__new_mystery_boxes` RENAME TO `mystery_boxes`;--> statement-breakpoint
CREATE UNIQUE INDEX `mystery_boxes_game_uq` ON `mystery_boxes` (`game_id`);