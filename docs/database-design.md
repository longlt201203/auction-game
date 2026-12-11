# Database Design

SQLite database for the Mystery Box Auction game. Implements the core concepts in [auction-game-core-concept.md](auction-game-core-concept.md).

- **Engine:** SQLite, through `better-sqlite3` and Drizzle ORM. The driver works under both Bun (`server.ts`) and Node (`next build`).
- **Schema source of truth:** `src/server/db/schema.ts`.
- **Migrations:** SQL files generated into `drizzle/`.
- **Database file:** `data/auction-game.db`, overridable with `DATABASE_PATH`.

## Entity relationships

```mermaid
erDiagram
    players ||--o{ game_players : "joins as"
    games ||--o{ game_players : has
    games ||--|| mystery_boxes : has
    mystery_boxes ||--o{ box_items : contains
    item_definitions ||--o{ box_items : "instance of"
    item_collections ||--o{ item_collection_items : groups
    item_definitions ||--o{ item_collection_items : "in collection"
    games ||--o{ clues : has
    clues ||--o{ clue_grants : "known via"
    game_players ||--o{ clue_grants : knows
    games ||--o{ auctions : runs
    clues ||--o| auctions : "sold in"
    auctions ||--o{ bids : receives
    game_players ||--o{ bids : places
    game_players ||--o{ transactions : "balance changes"
    game_players ||--o{ buff_purchases : buys
    buff_purchases ||--o{ transactions : "paid / paid out"
```

## Tables

| Table | Purpose | Key rules enforced in the database |
| --- | --- | --- |
| `players` | A person, identified by a generated id; there is no auth yet. | none |
| `games` | One game session, with its lifecycle status and current round and phase. A room can play several games in a row, each its own row with the same `room_code`. | `room_code` indexed, not unique; round between 0 and 4; status and phase restricted to known values. |
| `game_players` | A player's seat in a game, with their current `balance`. | One seat per player per game. |
| `item_categories` | Admin-managed categories: `name`, an optional `icon_url` (an uploaded file or an external URL) and `value_multiplier_bp`, the value multiplier in basis points (10000 = ×1, default) applied to its items' values. `enabled` (default true): a disabled category keeps its items, but box generation skips it and them. | Name unique ignoring case (unique index on `lower(name)`); multiplier between 1000 and 50000 (×0.1 to ×5). |
| `item_definitions` | The item catalog. It holds only what an item is: name, `category_id` and an optional `image_url` (an uploaded file or an external URL; when it's empty, the category icon is shown) and `enabled` (default true): box generation only draws enabled items in enabled categories; disabling keeps the item, and the boxes it's already in, intact. `rarities` (JSON array; null = every rarity) limits the rarities its placements get, and `fixed_price` (null = none) fixes their value (concept doc sections 4.2 and 4.4). | `category_id` references `item_categories` with `ON DELETE RESTRICT`, so a category that has items can't be deleted. `rarities` (non-empty, known values) and `fixed_price` (0 to 1,000,000,000) are checked by the API only: a CHECK would rebuild the table. |
| `item_collections` | Admin-managed groups of catalog items: `name` (unique ignoring case), optional `description` and `image_url` (cover), `bonus_per_item_bp` (default 100 = 1%) and `min_items` (default 1), bounds checked by the API. An item can be in any number of collections, separately from its one category. They pay the collection bonus (concept doc section 7.12), as a `collection_bonus` transaction at the reveal. | Deleting a collection keeps its items. |
| `item_collection_items` | The many-to-many link: (`collection_id`, `item_definition_id`) primary key, `added_at`. | Both foreign keys `ON DELETE CASCADE`: deleting a collection or an item removes its links. Indexed by item. |
| `rarity_rates` | The drop rate for each rarity (basis points) used by box generation; categories share each rarity's rate equally. A rarity with no row uses the default rate. | Rarity is one of the known values; rate is between 0 and 10000. The API checks that the rates add up to 10000. |
| `rarity_value_ranges` | The minimum and maximum value for each rarity. A placed item's value is a random whole number in that range. A rarity with no row uses the default range. | Rarity is one of the known values; `min_value` ≥ 0 and `max_value` ≥ `min_value`. |
| `box_settings` | The box grid size new games use: a single row (`id` = 1). No row: the default size (16×16). | Each side is between 8 and 24. |
| `mystery_boxes` | A game's box, with its own width and height (the setting when it was generated), plus its cash snapshot. | One box per game; `cash_ratio_bp` is 0 or between 100 and 4000. |
| `box_items` | An item placed on the box grid, with the rarity, size and value generated for that placement (the final value, category multiplier included). | Rarity is one of the known values; the footprint lies inside the largest allowed grid (24×24); the app keeps it inside its own box; each side is between 1 and 4; value ≥ 0. |
| `clues` | A clue offered in a given round (1–4) and phase. | Phase is one of the 3 clue phases. |
| `clue_grants` | Which game player knows which clue, and what they paid for it. | Primary key is (clue, game player); price ≥ 0. |
| `auctions` | A clue auction (one per round) or a final box auction: the whole box, or one of its two halves (`part`, section 7.9 of the concept doc). | A clue auction must name a clue and a round; a box auction must name neither. One clue auction per game and round, one box auction per game and part. `part` is null for clue auctions and for box auctions recorded before halves (whole box); it has no CHECK, because adding one would rebuild the table. |
| `bids` | Every bid placed in an auction. | Amount > 0. |
| `transactions` | An append-only ledger of every balance change. | Reason is one of the known values. |
| `buff_purchases` | A buff a game player bought in a personal purchase phase: the round, the buff as offered (`content`, JSON), the price paid, and at the reveal what it did (`result`, JSON; null for buffs whose buyer didn't win the box). Offers that weren't bought aren't stored. | Round between 1 and 4; price ≥ 0. |

## Design decisions

- **Money is stored as integers in whole currency units.** The cash ratio is stored in basis points (`cash_ratio_bp`, where 2000 means 20%) to avoid floating-point errors. `computeCashValue()` in `src/shared/game-constants.ts` applies `CashValue = round(TotalItemValue × CashRatio)`.
- **Generated attributes live on the placement.** The catalog item only says what an item is. Rarity, size and value are generated for each placement and stored in `box_items`. `mystery_boxes.total_item_value` and `cash_value` are computed when the box is generated. A box is immutable once created, so later changes to the catalog, rates or value ranges don't affect past games.
- **Item placement:** `(x, y)` is the item's top-left cell, counted from 0. `width` and `height` are the generated footprint. Overlap between items can't be expressed as a SQLite CHECK, so the generator must validate it.
- **Who knows a clue:** for any clue, `clue_grants` records which players know it:
  - a personal purchase creates a grant for the buyer, with the price paid;
  - a shared reveal creates a grant for every player in the game, with price 0;
  - a clue auction creates a grant for the winner.
- **Balance and ledger:** `game_players.balance` is a cached sum of that player's rows in `transactions`. Every change must insert a transaction and update the balance in the same database transaction.
- **IDs are UUID strings** generated in the app. Timestamps are stored as integer milliseconds, which Drizzle exposes as `Date`.
- **Connection pragmas:** `journal_mode=WAL`, `foreign_keys=ON` (SQLite turns foreign-key checks off by default) and `busy_timeout=5000`.
- **Shared enums:** status, phase and rarity values live in `src/shared/game-constants.ts`. Both the CHECK constraints and the TypeScript types are generated from them, so the database and the code can't drift apart.

## Deliberately left open (not yet designed)

These are undecided in the concept doc. The schema has room for each of them without committing to an answer:

- **Clue content:** `clues.content` holds a `ClueContent` (`src/shared/clues.ts`): the definition id, kind, price, title, rendered text and raw values. Clue definitions live in `src/config/clues.json`, not in the database.
- **Gameplay** (decided; see section 7 of the concept doc):
  - **Bids:** both sealed opening bids (written when they're revealed; passes are not stored) and live raises go to `bids`.
  - **Transactions:** the box winner gets a `box_auction` transaction (minus their bid) and a `box_payout` transaction (plus the box's total value). When the box sold at a loss, every other player gets a `box_loss_share` transaction (their share of 75% of the loss). A player who called the final auction gets a `final_call_penalty` transaction (minus the penalty) when the game finishes.
  - **Final balances:** they are the score; `game_players.balance` holds each player's final money.
  - **Live games:** games run in server memory. On startup, games left in `lobby` or `in_progress` are marked `abandoned`.
- **Starting balance and other balancing parameters:** the starting balance (100,000) is written as an `initial_balance` transaction when the game starts. Clue prices are set per clue in `src/config/clues.json`.
- **Balancing.** `bun run db:seed` loads the admin seed in `seed/` (exported with `bun run db:export-seed`), currently 28 catalog items. The default rarity rates, value ranges and size distribution are placeholders, not balanced numbers.
