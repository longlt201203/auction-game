// Core database schema. Spec: docs/auction-game-core-concept.md, design notes: docs/database-design.md.
// After changing this file run `bun run db:generate` and commit the generated SQL in drizzle/.
// Relative imports only: drizzle-kit loads this file without the tsconfig "@/" alias.
import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import {
  AUCTION_STATUSES,
  AUCTION_TYPES,
  BOX_PARTS,
  CLUE_PHASES,
  CLUE_ROUNDS,
  GAME_PHASES,
  GAME_STATUSES,
  ITEM_RARITIES,
  ITEM_SIZE_MAX,
  ITEM_SIZE_MIN,
  MAX_BOX_SIDE,
  MAX_CASH_RATIO_BP,
  MAX_CATEGORY_MULTIPLIER_BP,
  MIN_BOX_SIDE,
  MIN_CASH_RATIO_BP,
  MIN_CATEGORY_MULTIPLIER_BP,
  DEFAULT_CATEGORY_MULTIPLIER_BP,
  DEFAULT_COLLECTION_BONUS_PER_ITEM_BP,
  DEFAULT_COLLECTION_MIN_ITEMS,
  RATE_TOTAL_BP,
  TRANSACTION_REASONS,
  type ItemRarity,
} from "../../shared/game-constants";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = (column = "created_at") =>
  integer(column, { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

/** SQL `IN (...)` list for CHECK constraints built from the shared enum arrays. */
const inList = (values: readonly (string | number)[]) =>
  sql.raw(values.map((v) => (typeof v === "number" ? String(v) : `'${v}'`)).join(", "));

// ---------------------------------------------------------------------------
// Players & games
// ---------------------------------------------------------------------------

/** A person who can join games. No auth yet: identified by a generated id kept client-side. */
export const players = sqliteTable("players", {
  id: id(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

/** One multiplayer game session (4 clue rounds + final auction). */
export const games = sqliteTable(
  "games",
  {
    id: id(),
    /** Human-friendly code used as the Socket.IO room id. */
    roomCode: text("room_code").notNull(),
    status: text("status", { enum: GAME_STATUSES }).notNull().default("lobby"),
    /** 0 while in the lobby, 1-4 during clue rounds; stays 4 during final auction/reveal. */
    currentRound: integer("current_round").notNull().default(0),
    /** Null while in the lobby or after the game finished. */
    currentPhase: text("current_phase", { enum: GAME_PHASES }),
    createdAt: createdAt(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    // Not unique: a room plays a series of games, one record each.
    index("games_room_code_idx").on(t.roomCode),
    check("games_status_ck", sql`${t.status} IN (${inList(GAME_STATUSES)})`),
    check("games_round_ck", sql`${t.currentRound} BETWEEN 0 AND ${sql.raw(String(CLUE_ROUNDS))}`),
    check("games_phase_ck", sql`${t.currentPhase} IS NULL OR ${t.currentPhase} IN (${inList(GAME_PHASES)})`),
  ],
);

/** A player's seat in a game, holding their in-game money. */
export const gamePlayers = sqliteTable(
  "game_players",
  {
    id: id(),
    gameId: text("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    playerId: text("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    /** Current money; the starting amount is a balancing decision (not yet specified). */
    balance: integer("balance").notNull().default(0),
    joinedAt: createdAt("joined_at"),
  },
  (t) => [
    uniqueIndex("game_players_game_player_uq").on(t.gameId, t.playerId),
    index("game_players_player_idx").on(t.playerId),
  ],
);

// ---------------------------------------------------------------------------
// Item catalog & mystery box
// ---------------------------------------------------------------------------

/** Admin-managed item categories. Names are unique, ignoring case. */
export const itemCategories = sqliteTable(
  "item_categories",
  {
    id: id(),
    name: text("name").notNull(),
    /** Optional icon: an uploaded file ("/api/uploads/<file>") or an external http(s) URL. */
    iconUrl: text("icon_url"),
    /** Value multiplier in basis points (10000 = ×1): an item's value is its rarity value × this. */
    valueMultiplierBp: integer("value_multiplier_bp").notNull().default(DEFAULT_CATEGORY_MULTIPLIER_BP),
    /** Disabled categories keep their items but box generation skips them (and the players' catalog omits them). */
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("item_categories_name_uq").on(sql`lower(${t.name})`),
    check(
      "item_categories_multiplier_ck",
      sql`${t.valueMultiplierBp} BETWEEN ${sql.raw(String(MIN_CATEGORY_MULTIPLIER_BP))} AND ${sql.raw(String(MAX_CATEGORY_MULTIPLIER_BP))}`,
    ),
  ],
);

/**
 * Catalog of item types that can be placed in boxes: identity only (name, category, picture).
 * Rarity, size and value are generated per placement during box generation (see box_items).
 */
export const itemDefinitions = sqliteTable(
  "item_definitions",
  {
    id: id(),
    name: text("name").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => itemCategories.id, { onDelete: "restrict" }),
    /** Optional picture: an uploaded file ("/api/uploads/<file>") or an external http(s) URL. */
    imageUrl: text("image_url"),
    /** Disabled items stay in the catalog (and in past boxes) but box generation skips them. */
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    /**
     * The rarities a placement of this item may get (JSON array of ITEM_RARITIES, non-empty, validated by the
     * API); null = every rarity.
     */
    rarities: text("rarities", { mode: "json" }).$type<ItemRarity[]>(),
    /**
     * Fixed value: every placement of the item is worth exactly this, whatever its rarity, without the category
     * multiplier. null = drawn from the rarity's value range as usual. ≥ 0, validated by the API (no CHECK, which
     * would rebuild the table).
     */
    fixedPrice: integer("fixed_price"),
  },
  (t) => [index("item_definitions_category_idx").on(t.categoryId)],
);

/**
 * Admin-managed collections of catalog items: a many-to-many grouping (item_collection_items), separate from the
 * item's one category. Names are unique, ignoring case. They pay the collection bonus (concept doc section 7.12).
 */
export const itemCollections = sqliteTable(
  "item_collections",
  {
    id: id(),
    name: text("name").notNull(),
    description: text("description"),
    /** Optional cover picture: an uploaded file ("/api/uploads/<file>") or an external http(s) URL. */
    imageUrl: text("image_url"),
    /**
     * Collection bonus rate per different item of the collection in a sold part, basis points (100 = 1%).
     * Bounds (MIN/MAX_COLLECTION_BONUS_PER_ITEM_BP) checked by the API only: a CHECK would rebuild the table.
     */
    bonusPerItemBp: integer("bonus_per_item_bp").notNull().default(DEFAULT_COLLECTION_BONUS_PER_ITEM_BP),
    /** The bonus applies only when a sold part holds at least this many different items of it (1 to MAX, by the API). */
    minItems: integer("min_items").notNull().default(DEFAULT_COLLECTION_MIN_ITEMS),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("item_collections_name_uq").on(sql`lower(${t.name})`)],
);

/** Which items are in which collection. Deleting either side removes the link. */
export const itemCollectionItems = sqliteTable(
  "item_collection_items",
  {
    collectionId: text("collection_id")
      .notNull()
      .references(() => itemCollections.id, { onDelete: "cascade" }),
    itemDefinitionId: text("item_definition_id")
      .notNull()
      .references(() => itemDefinitions.id, { onDelete: "cascade" }),
    addedAt: createdAt("added_at"),
  },
  (t) => [
    primaryKey({ columns: [t.collectionId, t.itemDefinitionId] }),
    index("item_collection_items_item_idx").on(t.itemDefinitionId),
  ],
);

/**
 * Value range per rarity used by box generation: a placed item's value is uniform in [min_value, max_value].
 * Rows may be missing: the app falls back to DEFAULT_RARITY_VALUE_RANGES.
 */
export const rarityValueRanges = sqliteTable(
  "rarity_value_ranges",
  {
    rarity: text("rarity", { enum: ITEM_RARITIES }).primaryKey(),
    minValue: integer("min_value").notNull(),
    maxValue: integer("max_value").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    check("rarity_value_ranges_rarity_ck", sql`${t.rarity} IN (${inList(ITEM_RARITIES)})`),
    check("rarity_value_ranges_values_ck", sql`${t.minValue} >= 0 AND ${t.maxValue} >= ${t.minValue}`),
  ],
);

/**
 * Drop rate per rarity used by box generation, in basis points (all rows sum to 10000).
 * Rows may be missing: the app falls back to DEFAULT_RARITY_RATES_BP. Category is chosen uniformly.
 */
export const rarityRates = sqliteTable(
  "rarity_rates",
  {
    rarity: text("rarity", { enum: ITEM_RARITIES }).primaryKey(),
    rateBp: integer("rate_bp").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    check("rarity_rates_rarity_ck", sql`${t.rarity} IN (${inList(ITEM_RARITIES)})`),
    check("rarity_rates_rate_ck", sql`${t.rateBp} BETWEEN 0 AND ${sql.raw(String(RATE_TOTAL_BP))}`),
  ],
);

/**
 * Global box settings: a single row (id = 1). Missing: the app uses DEFAULT_BOX_SIZE.
 * Only the grid size for now; a game's box stores its own size, so changing it doesn't affect past games.
 */
export const boxSettings = sqliteTable(
  "box_settings",
  {
    id: integer("id").primaryKey(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    check("box_settings_single_row_ck", sql`${t.id} = 1`),
    check(
      "box_settings_size_ck",
      sql`${t.width} BETWEEN ${sql.raw(String(MIN_BOX_SIDE))} AND ${sql.raw(String(MAX_BOX_SIDE))}
        AND ${t.height} BETWEEN ${sql.raw(String(MIN_BOX_SIDE))} AND ${sql.raw(String(MAX_BOX_SIDE))}`,
    ),
  ],
);

/** The single mystery box of a game. Immutable once generated. */
export const mysteryBoxes = sqliteTable(
  "mystery_boxes",
  {
    id: id(),
    gameId: text("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    /** Cash ratio in basis points: 0 = no cash, otherwise 100..4000 (1%..40%). */
    cashRatioBp: integer("cash_ratio_bp").notNull().default(0),
    /** Snapshots computed at generation: sum of box_items.value, and round(totalItemValue * ratio). */
    totalItemValue: integer("total_item_value").notNull(),
    cashValue: integer("cash_value").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("mystery_boxes_game_uq").on(t.gameId),
    check(
      "mystery_boxes_cash_ratio_ck",
      sql`${t.cashRatioBp} = 0 OR ${t.cashRatioBp} BETWEEN ${sql.raw(String(MIN_CASH_RATIO_BP))} AND ${sql.raw(String(MAX_CASH_RATIO_BP))}`,
    ),
    check("mystery_boxes_values_ck", sql`${t.totalItemValue} >= 0 AND ${t.cashValue} >= 0`),
  ],
);

/**
 * An item placed on a box grid. (x, y) is the top-left cell, 0-based.
 * Rarity, size and value are generated for this placement (the catalog item only gives name/category/picture).
 * Non-overlap cannot be expressed as a CHECK; validate placements in app code.
 */
export const boxItems = sqliteTable(
  "box_items",
  {
    id: id(),
    boxId: text("box_id")
      .notNull()
      .references(() => mysteryBoxes.id, { onDelete: "cascade" }),
    itemDefinitionId: text("item_definition_id")
      .notNull()
      .references(() => itemDefinitions.id, { onDelete: "restrict" }),
    rarity: text("rarity", { enum: ITEM_RARITIES }).notNull(),
    x: integer("x").notNull(),
    y: integer("y").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    /** Generated value of this placement. */
    value: integer("value").notNull(),
  },
  (t) => [
    index("box_items_box_idx").on(t.boxId),
    check("box_items_rarity_ck", sql`${t.rarity} IN (${inList(ITEM_RARITIES)})`),
    check(
      "box_items_bounds_ck",
      sql`${t.x} >= 0 AND ${t.y} >= 0
        AND ${t.width} BETWEEN ${sql.raw(String(ITEM_SIZE_MIN))} AND ${sql.raw(String(ITEM_SIZE_MAX))}
        AND ${t.height} BETWEEN ${sql.raw(String(ITEM_SIZE_MIN))} AND ${sql.raw(String(ITEM_SIZE_MAX))}
        AND ${t.x} + ${t.width} <= ${sql.raw(String(MAX_BOX_SIDE))}
        AND ${t.y} + ${t.height} <= ${sql.raw(String(MAX_BOX_SIDE))}`,
    ),
    check("box_items_value_ck", sql`${t.value} >= 0`),
  ],
);

// ---------------------------------------------------------------------------
// Clues
// ---------------------------------------------------------------------------

/** A piece of information about a game's box, offered in a given round and phase. */
export const clues = sqliteTable(
  "clues",
  {
    id: id(),
    gameId: text("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    phase: text("phase", { enum: CLUE_PHASES }).notNull(),
    /** Clue kinds/content are not designed yet: JSON payload, typed in app code. */
    content: text("content", { mode: "json" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("clues_game_round_idx").on(t.gameId, t.round),
    check("clues_round_ck", sql`${t.round} BETWEEN 1 AND ${sql.raw(String(CLUE_ROUNDS))}`),
    check("clues_phase_ck", sql`${t.phase} IN (${inList(CLUE_PHASES)})`),
  ],
);

/** Which game player knows which clue: personal purchase, shared reveal (granted to all), or auction win. */
export const clueGrants = sqliteTable(
  "clue_grants",
  {
    clueId: text("clue_id")
      .notNull()
      .references(() => clues.id, { onDelete: "cascade" }),
    gamePlayerId: text("game_player_id")
      .notNull()
      .references(() => gamePlayers.id, { onDelete: "cascade" }),
    /** Price paid; 0 for shared clues. */
    pricePaid: integer("price_paid").notNull().default(0),
    grantedAt: createdAt("granted_at"),
  },
  (t) => [
    primaryKey({ columns: [t.clueId, t.gamePlayerId] }),
    index("clue_grants_game_player_idx").on(t.gamePlayerId),
    check("clue_grants_price_ck", sql`${t.pricePaid} >= 0`),
  ],
);

/**
 * A buff bought in a personal purchase phase (section 7.8 of the concept doc). Offers that weren't bought aren't
 * stored. `result` is filled at the reveal for the box winner's buffs (the only ones that apply).
 */
export const buffPurchases = sqliteTable(
  "buff_purchases",
  {
    id: id(),
    gamePlayerId: text("game_player_id")
      .notNull()
      .references(() => gamePlayers.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    /** The buff as offered (BuffContent): JSON, typed in app code. */
    content: text("content", { mode: "json" }).notNull(),
    pricePaid: integer("price_paid").notNull(),
    /** What it did at the reveal (BuffResult); null until then, and for buffs whose buyer didn't win the box. */
    result: text("result", { mode: "json" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("buff_purchases_game_player_idx").on(t.gamePlayerId),
    check("buff_purchases_round_ck", sql`${t.round} BETWEEN 1 AND ${sql.raw(String(CLUE_ROUNDS))}`),
    check("buff_purchases_price_ck", sql`${t.pricePaid} >= 0`),
  ],
);

// ---------------------------------------------------------------------------
// Auctions & money
// ---------------------------------------------------------------------------

/** A clue auction (one per round, phase 3) or the final mystery box auction. */
export const auctions = sqliteTable(
  "auctions",
  {
    id: id(),
    gameId: text("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    type: text("type", { enum: AUCTION_TYPES }).notNull(),
    /** 1-4 for clue auctions, null for the box auction. */
    round: integer("round"),
    /** Lot being sold when type = 'clue'. */
    clueId: text("clue_id").references(() => clues.id, { onDelete: "cascade" }),
    /**
     * Box auctions: the whole box or the half sold (BOX_PARTS, section 7.9). Null for clue auctions, and for box
     * auctions recorded before halves existed (they sold the whole box). No CHECK: adding one would rebuild the table.
     */
    part: text("part", { enum: BOX_PARTS }),
    status: text("status", { enum: AUCTION_STATUSES }).notNull().default("pending"),
    winnerGamePlayerId: text("winner_game_player_id").references(() => gamePlayers.id, { onDelete: "set null" }),
    winningAmount: integer("winning_amount"),
    openedAt: integer("opened_at", { mode: "timestamp_ms" }),
    closedAt: integer("closed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("auctions_game_idx").on(t.gameId),
    // At most one clue auction per round, and one box auction per part (whole, or each half).
    uniqueIndex("auctions_game_round_type_uq").on(t.gameId, t.type, t.round),
    uniqueIndex("auctions_box_part_uq")
      .on(t.gameId, t.part)
      .where(sql`${t.type} = 'box'`),
    check("auctions_type_ck", sql`${t.type} IN (${inList(AUCTION_TYPES)})`),
    check("auctions_status_ck", sql`${t.status} IN (${inList(AUCTION_STATUSES)})`),
    check(
      "auctions_shape_ck",
      sql`(${t.type} = 'clue' AND ${t.clueId} IS NOT NULL AND ${t.round} BETWEEN 1 AND ${sql.raw(String(CLUE_ROUNDS))})
        OR (${t.type} = 'box' AND ${t.clueId} IS NULL AND ${t.round} IS NULL)`,
    ),
    check("auctions_winning_amount_ck", sql`${t.winningAmount} IS NULL OR ${t.winningAmount} >= 0`),
  ],
);

/** A bid in an auction. Bidding format (sealed, ascending, ...) is not decided; this table supports any of them. */
export const bids = sqliteTable(
  "bids",
  {
    id: id(),
    auctionId: text("auction_id")
      .notNull()
      .references(() => auctions.id, { onDelete: "cascade" }),
    gamePlayerId: text("game_player_id")
      .notNull()
      .references(() => gamePlayers.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("bids_auction_amount_idx").on(t.auctionId, t.amount),
    index("bids_game_player_idx").on(t.gamePlayerId),
    check("bids_amount_ck", sql`${t.amount} > 0`),
  ],
);

/**
 * Append-only ledger of every balance change. game_players.balance must always equal
 * the sum of a player's transactions; write both in the same DB transaction.
 */
export const transactions = sqliteTable(
  "transactions",
  {
    id: id(),
    gamePlayerId: text("game_player_id")
      .notNull()
      .references(() => gamePlayers.id, { onDelete: "cascade" }),
    /** Signed: negative = money spent, positive = money received. */
    amount: integer("amount").notNull(),
    reason: text("reason", { enum: TRANSACTION_REASONS }).notNull(),
    clueId: text("clue_id").references(() => clues.id, { onDelete: "set null" }),
    auctionId: text("auction_id").references(() => auctions.id, { onDelete: "set null" }),
    buffPurchaseId: text("buff_purchase_id").references(() => buffPurchases.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("transactions_game_player_idx").on(t.gamePlayerId),
    check("transactions_reason_ck", sql`${t.reason} IN (${inList(TRANSACTION_REASONS)})`),
  ],
);
