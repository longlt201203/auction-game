CREATE TABLE `auctions` (
	`id` text PRIMARY KEY NOT NULL,
	`game_id` text NOT NULL,
	`type` text NOT NULL,
	`round` integer,
	`clue_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`winner_game_player_id` text,
	`winning_amount` integer,
	`opened_at` integer,
	`closed_at` integer,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clue_id`) REFERENCES `clues`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`winner_game_player_id`) REFERENCES `game_players`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "auctions_type_ck" CHECK("auctions"."type" IN ('clue', 'box')),
	CONSTRAINT "auctions_status_ck" CHECK("auctions"."status" IN ('pending', 'open', 'closed', 'cancelled')),
	CONSTRAINT "auctions_shape_ck" CHECK(("auctions"."type" = 'clue' AND "auctions"."clue_id" IS NOT NULL AND "auctions"."round" BETWEEN 1 AND 4)
        OR ("auctions"."type" = 'box' AND "auctions"."clue_id" IS NULL AND "auctions"."round" IS NULL)),
	CONSTRAINT "auctions_winning_amount_ck" CHECK("auctions"."winning_amount" IS NULL OR "auctions"."winning_amount" >= 0)
);
--> statement-breakpoint
CREATE INDEX `auctions_game_idx` ON `auctions` (`game_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `auctions_game_round_type_uq` ON `auctions` (`game_id`,`type`,`round`);--> statement-breakpoint
CREATE UNIQUE INDEX `auctions_box_per_game_uq` ON `auctions` (`game_id`) WHERE "auctions"."type" = 'box';--> statement-breakpoint
CREATE TABLE `bids` (
	`id` text PRIMARY KEY NOT NULL,
	`auction_id` text NOT NULL,
	`game_player_id` text NOT NULL,
	`amount` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`auction_id`) REFERENCES `auctions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`game_player_id`) REFERENCES `game_players`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "bids_amount_ck" CHECK("bids"."amount" > 0)
);
--> statement-breakpoint
CREATE INDEX `bids_auction_amount_idx` ON `bids` (`auction_id`,`amount`);--> statement-breakpoint
CREATE INDEX `bids_game_player_idx` ON `bids` (`game_player_id`);--> statement-breakpoint
CREATE TABLE `box_items` (
	`id` text PRIMARY KEY NOT NULL,
	`box_id` text NOT NULL,
	`item_definition_id` text NOT NULL,
	`x` integer NOT NULL,
	`y` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`value` integer NOT NULL,
	FOREIGN KEY (`box_id`) REFERENCES `mystery_boxes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_definition_id`) REFERENCES `item_definitions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "box_items_bounds_ck" CHECK("box_items"."x" >= 0 AND "box_items"."y" >= 0
        AND "box_items"."width" BETWEEN 1 AND 4
        AND "box_items"."height" BETWEEN 1 AND 4
        AND "box_items"."x" + "box_items"."width" <= 12
        AND "box_items"."y" + "box_items"."height" <= 12),
	CONSTRAINT "box_items_value_ck" CHECK("box_items"."value" >= 0)
);
--> statement-breakpoint
CREATE INDEX `box_items_box_idx` ON `box_items` (`box_id`);--> statement-breakpoint
CREATE TABLE `clue_grants` (
	`clue_id` text NOT NULL,
	`game_player_id` text NOT NULL,
	`price_paid` integer DEFAULT 0 NOT NULL,
	`granted_at` integer NOT NULL,
	PRIMARY KEY(`clue_id`, `game_player_id`),
	FOREIGN KEY (`clue_id`) REFERENCES `clues`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`game_player_id`) REFERENCES `game_players`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "clue_grants_price_ck" CHECK("clue_grants"."price_paid" >= 0)
);
--> statement-breakpoint
CREATE INDEX `clue_grants_game_player_idx` ON `clue_grants` (`game_player_id`);--> statement-breakpoint
CREATE TABLE `clues` (
	`id` text PRIMARY KEY NOT NULL,
	`game_id` text NOT NULL,
	`round` integer NOT NULL,
	`phase` text NOT NULL,
	`content` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "clues_round_ck" CHECK("clues"."round" BETWEEN 1 AND 4),
	CONSTRAINT "clues_phase_ck" CHECK("clues"."phase" IN ('personal_purchase', 'shared_reveal', 'clue_auction'))
);
--> statement-breakpoint
CREATE INDEX `clues_game_round_idx` ON `clues` (`game_id`,`round`);--> statement-breakpoint
CREATE TABLE `game_players` (
	`id` text PRIMARY KEY NOT NULL,
	`game_id` text NOT NULL,
	`player_id` text NOT NULL,
	`balance` integer DEFAULT 0 NOT NULL,
	`joined_at` integer NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `game_players_game_player_uq` ON `game_players` (`game_id`,`player_id`);--> statement-breakpoint
CREATE INDEX `game_players_player_idx` ON `game_players` (`player_id`);--> statement-breakpoint
CREATE TABLE `games` (
	`id` text PRIMARY KEY NOT NULL,
	`room_code` text NOT NULL,
	`status` text DEFAULT 'lobby' NOT NULL,
	`current_round` integer DEFAULT 0 NOT NULL,
	`current_phase` text,
	`created_at` integer NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	CONSTRAINT "games_status_ck" CHECK("games"."status" IN ('lobby', 'in_progress', 'finished', 'abandoned')),
	CONSTRAINT "games_round_ck" CHECK("games"."current_round" BETWEEN 0 AND 4),
	CONSTRAINT "games_phase_ck" CHECK("games"."current_phase" IS NULL OR "games"."current_phase" IN ('personal_purchase', 'shared_reveal', 'clue_auction', 'final_auction', 'reveal'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `games_room_code_uq` ON `games` (`room_code`);--> statement-breakpoint
CREATE TABLE `item_definitions` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`rarity` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`value` integer NOT NULL,
	CONSTRAINT "item_definitions_category_ck" CHECK("item_definitions"."category" IN ('food', 'jewelry', 'household_goods', 'electronics')),
	CONSTRAINT "item_definitions_rarity_ck" CHECK("item_definitions"."rarity" IN ('C', 'B', 'A', 'S', 'Z')),
	CONSTRAINT "item_definitions_size_ck" CHECK("item_definitions"."width" BETWEEN 1 AND 4
        AND "item_definitions"."height" BETWEEN 1 AND 4),
	CONSTRAINT "item_definitions_value_ck" CHECK("item_definitions"."value" >= 0)
);
--> statement-breakpoint
CREATE INDEX `item_definitions_category_rarity_idx` ON `item_definitions` (`category`,`rarity`);--> statement-breakpoint
CREATE TABLE `mystery_boxes` (
	`id` text PRIMARY KEY NOT NULL,
	`game_id` text NOT NULL,
	`width` integer DEFAULT 12 NOT NULL,
	`height` integer DEFAULT 12 NOT NULL,
	`cash_ratio_bp` integer DEFAULT 0 NOT NULL,
	`total_item_value` integer NOT NULL,
	`cash_value` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "mystery_boxes_cash_ratio_ck" CHECK("mystery_boxes"."cash_ratio_bp" = 0 OR "mystery_boxes"."cash_ratio_bp" BETWEEN 100 AND 4000),
	CONSTRAINT "mystery_boxes_values_ck" CHECK("mystery_boxes"."total_item_value" >= 0 AND "mystery_boxes"."cash_value" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mystery_boxes_game_uq` ON `mystery_boxes` (`game_id`);--> statement-breakpoint
CREATE TABLE `players` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`game_player_id` text NOT NULL,
	`amount` integer NOT NULL,
	`reason` text NOT NULL,
	`clue_id` text,
	`auction_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`game_player_id`) REFERENCES `game_players`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clue_id`) REFERENCES `clues`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`auction_id`) REFERENCES `auctions`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "transactions_reason_ck" CHECK("transactions"."reason" IN ('initial_balance', 'clue_purchase', 'clue_auction', 'box_auction', 'box_payout', 'adjustment'))
);
--> statement-breakpoint
CREATE INDEX `transactions_game_player_idx` ON `transactions` (`game_player_id`);