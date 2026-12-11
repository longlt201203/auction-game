// Buffs: bought instead of a clue in the personal purchase phase (section 7.8 of the concept doc). Buffs stay
// secret until the reveal. Two families of kinds:
// - item buffs (ITEM_BUFF_KINDS) change items of the opened box, and only for a player who wins the box or a
//   half of it (src/server/buffs/apply.ts);
// - rule buffs (the rest) bend a rule for their buyer whether they win or not: no final call penalty, no bank
//   fee, more loss share, a share of the box's value, free or extra purchases… (GameRoom in room.ts).
// Buff kinds are code, buff definitions are JSON (src/config/buffs.json).
import { z } from "zod";
import { ITEM_RARITIES, type ItemRarity } from "./game-constants";
import type { Localized } from "./i18n";

const rarity = z.enum(ITEM_RARITIES);
const percent = z.int().min(1).max(100);
const none = z.object({}).strict();

/** Which items a `boost_value` buff raises, among those that pass its filters. */
export const BUFF_PICKS = ["random", "most_valuable", "least_valuable", "largest", "smallest", "all"] as const;

export const BUFF_KIND_PARAMS = {
  /**
   * Raises `count` random items one rarity step (Z items can't go higher, so they're never picked; with
   * `maxRarity`, only items up to that rarity are). The value keeps its relative place in the new rarity's value
   * range: the middle of B becomes the middle of A.
   */
  upgrade_rarity: z.object({ count: z.int().min(1).max(5).default(1), maxRarity: rarity.optional() }).strict(),
  /**
   * Raises the value of `count` items by `percent` (100 = doubled), chosen by `pick` among the items that pass
   * the filters; `pick: "all"` raises every one of them. Filters: value in [minValue, maxValue], exactly
   * `rarity`, and with `randomCategory` one category picked at random among those in the box.
   */
  boost_value: z
    .object({
      pick: z.enum(BUFF_PICKS),
      count: z.int().min(1).max(20).default(1),
      percent: z.int().min(1).max(1000),
      minValue: z.int().min(0).optional(),
      maxValue: z.int().min(0).optional(),
      rarity: rarity.optional(),
      randomCategory: z.boolean().optional(),
    })
    .strict(),

  // --- Rule buffs (section 7.8): apply whether or not the buyer wins the box. ---
  /** If the buyer calls the final auction, they pay no penalty (section 7.6). */
  waive_final_penalty: none,
  /** Every loss share the buyer receives from another player's box (section 7.4) is raised by `percent` (100 = doubled), paid by the bank. */
  loss_share_boost: z.object({ percent: z.int().min(1).max(1000) }).strict(),
  /** The buyer gets `percent` of the whole box's value (items plus cash, without buffs) at the reveal. */
  box_value_share: z.object({ percent }).strict(),
  /** The buyer's next `count` personal purchases (clues or buffs) are free. */
  free_purchases: z.object({ count: z.int().min(1).max(5).default(1) }).strict(),
  /** The buyer pays no bank fee on box auctions they win (BOX_FEE_BP), so they can also bid up to all their money. */
  waive_box_fee: none,
  /** On a box part the buyer wins at a loss (price above the part's value plus its buff bonus), the bank pays back `percent` of that loss. */
  loss_insurance: z.object({ percent }).strict(),
  /** At the reveal, the buyer gets back `percent` of what they spent on clues this game (purchases and auctions). */
  clue_cashback: z.object({ percent }).strict(),
  /** The buyer may make `count` more personal purchases, beyond the limit of a phase (this one or a later one). */
  extra_purchases: z.object({ count: z.int().min(1).max(5).default(1) }).strict(),
  /** The buyer gets `percent` of what other players pay for the box parts they win. */
  commission: z.object({ percent }).strict(),
  /** If another player calls the final auction, the buyer gets `percent` of the penalty that player pays (section 7.6). */
  final_penalty_share: z.object({ percent: z.int().min(1).max(200) }).strict(),
  /** The bank pays back `percent` of the price of every box part the buyer wins, profit or loss. */
  win_rebate: z.object({ percent }).strict(),
  /** If the buyer wins no box part, they get `percent` of the whole box's value (items plus cash, without item buffs). */
  consolation: z.object({ percent }).strict(),
  /** On box parts the buyer wins at a profit (value plus item buff bonus above the price), the bank adds `percent` of that profit. */
  profit_boost: z.object({ percent: z.int().min(1).max(200) }).strict(),
  /** The collection bonus (section 7.12) of the box parts the buyer wins is raised by `percent` (100 = doubled), paid by the bank. */
  collection_boost: z.object({ percent: z.int().min(1).max(1000) }).strict(),
  /**
   * On the box parts the buyer wins, every collection needs `count` fewer different items to pay (never fewer
   * than 1). The bank pays the collection bonus that adds.
   */
  collection_min_reduce: z.object({ count: z.int().min(1).max(10).default(1) }).strict(),
  /** The buyer gets `percent` of the collection bonus paid to other players for the box parts they win. */
  collection_share: z.object({ percent }).strict(),
} as const;

/** Kinds that change the opened box's items, for box (or half) winners only. The others are rule buffs. */
export const ITEM_BUFF_KINDS = ["upgrade_rarity", "boost_value"] as const;
export type ItemBuffKind = (typeof ITEM_BUFF_KINDS)[number];

export type BuffKind = keyof typeof BUFF_KIND_PARAMS;
export type BuffParams<K extends BuffKind> = z.infer<(typeof BUFF_KIND_PARAMS)[K]>;

const localized = z.object({ en: z.string().min(1), vi: z.string().min(1) }).strict();

const base = z.object({
  /** Stable id, unique in the file; stored with every buff bought. */
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use kebab-case: lowercase letters, digits and dashes"),
  /** What the buff does, as players read it on the offer. One per language. */
  title: localized,
  price: z.int().min(0),
  /** Relative draw chance. */
  weight: z.number().positive().default(1),
});

const definitionSchemas = (Object.keys(BUFF_KIND_PARAMS) as BuffKind[]).map((kind) =>
  base.extend({ kind: z.literal(kind), params: BUFF_KIND_PARAMS[kind] }),
);

export const buffFileSchema = z
  .object({
    $schema: z.string().optional(),
    buffs: z.array(
      z.discriminatedUnion(
        "kind",
        definitionSchemas as unknown as [(typeof definitionSchemas)[number], ...(typeof definitionSchemas)[number][]],
      ),
    ),
  })
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    file.buffs.forEach((b, i) => {
      if (seen.has(b.id)) ctx.addIssue({ code: "custom", path: ["buffs", i, "id"], message: `Duplicate id "${b.id}"` });
      seen.add(b.id);
      const { minValue, maxValue } = b.params as { minValue?: number; maxValue?: number };
      if (minValue !== undefined && maxValue !== undefined) {
        if (minValue > maxValue) {
          ctx.addIssue({ code: "custom", path: ["buffs", i, "params"], message: `"${b.id}": minValue is above maxValue` });
        }
      }
    });
  });

type Base = z.infer<typeof base>;
export type BuffDefinition = { [K in BuffKind]: Base & { kind: K; params: BuffParams<K> } }[BuffKind];

/** A buff as offered and bought: copied from its definition when drawn, so later JSON edits don't change it. */
export type BuffContent = {
  [K in BuffKind]: Pick<Base, "title" | "price"> & { kind: K; params: BuffParams<K>; definitionId: string };
}[BuffKind];
export type ItemBuffContent = Extract<BuffContent, { kind: ItemBuffKind }>;

export function isItemBuff(buff: BuffContent): buff is ItemBuffContent {
  return (ITEM_BUFF_KINDS as readonly string[]).includes(buff.kind);
}

/** The buff's params, typed by kind. */
export function buffParams<K extends BuffKind>(buff: BuffContent, kind: K): BuffParams<K> | null {
  return buff.kind === kind ? (buff.params as BuffParams<K>) : null;
}

/** One item a buff changed. `itemIndex` is the item's index in the box's `items`. */
export interface BuffEffect {
  itemIndex: number;
  before: { rarity: ItemRarity; value: number };
  after: { rarity: ItemRarity; value: number };
}

/**
 * What a buff did at the reveal.
 * - Item buffs: the items it changed and the money it added to the parts its changes landed in (0 when nothing
 *   qualified). A cut item counts at its share in each sold half (section 7.9), so that can be less than the
 *   items' value gain, and part of it can go to the other half's winner.
 * - Rule buffs: no effects; `bonus` is the money it paid the buyer, or with `saved` the money the buyer didn't
 *   have to pay (a waived penalty or fee, free purchases). `used` marks a buff that worked without money changing
 *   hands (extra purchases).
 */
export interface BuffResult {
  effects: BuffEffect[];
  bonus: number;
  saved?: boolean;
  used?: boolean;
}

/** A buff offered to the viewing player in the personal purchase phase. */
export interface BuffOffer {
  buffId: string;
  title: Localized;
  price: number;
  bought: boolean;
  /** What the viewer paid, once bought (0 for a free purchase); null before. */
  pricePaid: number | null;
}

/** A buff the viewing player owns in the current game. */
export interface OwnedBuff {
  buffId: string;
  round: number;
  title: Localized;
  pricePaid: number;
}

/** Every buff bought in the game, shown at the reveal. */
export interface RevealedBuff extends OwnedBuff {
  playerId: string;
  /** Null for item buffs of players who didn't win the box or a half of it. Rule buffs always have one. */
  result: BuffResult | null;
}
