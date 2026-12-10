DROP INDEX `auctions_box_per_game_uq`;--> statement-breakpoint
ALTER TABLE `auctions` ADD `part` text;--> statement-breakpoint
CREATE UNIQUE INDEX `auctions_box_part_uq` ON `auctions` (`game_id`,`part`) WHERE "auctions"."type" = 'box';