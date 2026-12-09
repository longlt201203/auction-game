CREATE TABLE `rarity_rates` (
	`rarity` text PRIMARY KEY NOT NULL,
	`rate_bp` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "rarity_rates_rarity_ck" CHECK("rarity_rates"."rarity" IN ('C', 'B', 'A', 'S', 'Z')),
	CONSTRAINT "rarity_rates_rate_ck" CHECK("rarity_rates"."rate_bp" BETWEEN 0 AND 10000)
);
