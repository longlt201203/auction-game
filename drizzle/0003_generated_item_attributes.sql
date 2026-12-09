CREATE TABLE `rarity_value_ranges` (
	`rarity` text PRIMARY KEY NOT NULL,
	`min_value` integer NOT NULL,
	`max_value` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "rarity_value_ranges_rarity_ck" CHECK("rarity_value_ranges"."rarity" IN ('C', 'B', 'A', 'S', 'Z')),
	CONSTRAINT "rarity_value_ranges_values_ck" CHECK("rarity_value_ranges"."min_value" >= 0 AND "rarity_value_ranges"."max_value" >= "rarity_value_ranges"."min_value")
);
--> statement-breakpoint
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
        AND "__new_box_items"."x" + "__new_box_items"."width" <= 12
        AND "__new_box_items"."y" + "__new_box_items"."height" <= 12),
	CONSTRAINT "box_items_value_ck" CHECK("__new_box_items"."value" >= 0)
);
--> statement-breakpoint
-- Hand-edited: old box_items had no rarity; take it from the catalog item (rarity was an item attribute before this migration).
INSERT INTO `__new_box_items`("id", "box_id", "item_definition_id", "rarity", "x", "y", "width", "height", "value") SELECT b."id", b."box_id", b."item_definition_id", d."rarity", b."x", b."y", b."width", b."height", b."value" FROM `box_items` b JOIN `item_definitions` d ON d."id" = b."item_definition_id";--> statement-breakpoint
DROP TABLE `box_items`;--> statement-breakpoint
ALTER TABLE `__new_box_items` RENAME TO `box_items`;--> statement-breakpoint
CREATE INDEX `box_items_box_idx` ON `box_items` (`box_id`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_item_definitions` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`image_url` text,
	CONSTRAINT "item_definitions_category_ck" CHECK("__new_item_definitions"."category" IN ('food', 'jewelry', 'household_goods', 'electronics'))
);
--> statement-breakpoint
INSERT INTO `__new_item_definitions`("id", "name", "category", "image_url") SELECT "id", "name", "category", "image_url" FROM `item_definitions`;--> statement-breakpoint
DROP TABLE `item_definitions`;--> statement-breakpoint
ALTER TABLE `__new_item_definitions` RENAME TO `item_definitions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `item_definitions_category_idx` ON `item_definitions` (`category`);
