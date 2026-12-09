DROP INDEX `games_room_code_uq`;--> statement-breakpoint
CREATE INDEX `games_room_code_idx` ON `games` (`room_code`);