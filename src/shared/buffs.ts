// Buffs: bought instead of a clue in the personal purchase phase (section 7.8 of the concept doc). A buff raises
// what its buyer gets from the box, and only matters if that player wins the final auction: at the reveal, the
// winner's buffs are applied to the opened box and the extra value is paid to them as a bonus. Buffs stay secret
// until then. Buff kinds are code (src/server/buffs/apply.ts), buff definitions are JSON (src/config/buffs.json).
import { z } from "zod";
import { ITEM_RARITIES, type ItemRarity } from "./game-constants";
import type { Localized } from "./i18n";

const rarity = z.enum(ITEM_RARITIES);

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
} as const;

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
export type BuffContent = Pick<BuffDefinition, "kind" | "params" | "title" | "price"> & { definitionId: string };

/** One item a buff changed. `itemIndex` is the item's index in the box's `items`. */
export interface BuffEffect {
  itemIndex: number;
  before: { rarity: ItemRarity; value: number };
  after: { rarity: ItemRarity; value: number };
}

/**
 * What a buff did at the reveal: the items it changed and the money it added to the parts its changes landed in
 * (0 when nothing qualified). A cut item counts at its share in each sold half (section 7.9), so that can be less
 * than the items' value gain, and part of it can go to the other half's winner.
 */
export interface BuffResult {
  effects: BuffEffect[];
  bonus: number;
}

/** A buff offered to the viewing player in the personal purchase phase. */
export interface BuffOffer {
  buffId: string;
  title: Localized;
  price: number;
  bought: boolean;
}

/** A buff the viewing player owns in the current game. */
export interface OwnedBuff {
  buffId: string;
  round: number;
  title: Localized;
  pricePaid: number;
}

/** Every buff bought in the game, shown at the reveal. Only box winners' buffs apply (`result`). */
export interface RevealedBuff extends OwnedBuff {
  playerId: string;
  /** Null for buffs of players who didn't win the box or a half of it. */
  result: BuffResult | null;
}
