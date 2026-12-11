CREATE TABLE `item_collection_items` (
	`collection_id` text NOT NULL,
	`item_definition_id` text NOT NULL,
	`added_at` integer NOT NULL,
	PRIMARY KEY(`collection_id`, `item_definition_id`),
	FOREIGN KEY (`collection_id`) REFERENCES `item_collections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_definition_id`) REFERENCES `item_definitions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `item_collection_items_item_idx` ON `item_collection_items` (`item_definition_id`);--> statement-breakpoint
CREATE TABLE `item_collections` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`image_url` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_collections_name_uq` ON `item_collections` (lower("name"));