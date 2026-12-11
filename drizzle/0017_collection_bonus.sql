PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`game_player_id` text NOT NULL,
	`amount` integer NOT NULL,
	`reason` text NOT NULL,
	`clue_id` text,
	`auction_id` text,
	`buff_purchase_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`game_player_id`) REFERENCES `game_players`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clue_id`) REFERENCES `clues`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`auction_id`) REFERENCES `auctions`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`buff_purchase_id`) REFERENCES `buff_purchases`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "transactions_reason_ck" CHECK("__new_transactions"."reason" IN ('initial_balance', 'clue_purchase', 'clue_auction', 'box_auction', 'box_payout', 'box_loss_share', 'box_fee', 'final_call_penalty', 'buff_purchase', 'buff_bonus', 'investment_fund', 'collection_bonus', 'adjustment'))
);
--> statement-breakpoint
INSERT INTO `__new_transactions`("id", "game_player_id", "amount", "reason", "clue_id", "auction_id", "buff_purchase_id", "created_at") SELECT "id", "game_player_id", "amount", "reason", "clue_id", "auction_id", "buff_purchase_id", "created_at" FROM `transactions`;--> statement-breakpoint
DROP TABLE `transactions`;--> statement-breakpoint
ALTER TABLE `__new_transactions` RENAME TO `transactions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `transactions_game_player_idx` ON `transactions` (`game_player_id`);