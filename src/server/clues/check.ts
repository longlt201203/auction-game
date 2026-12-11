// `bun run clues:check`: validate src/config/clues.json, regenerate its JSON Schema (editor autocomplete),
// and try every clue against generated boxes. Exits 1 on any problem. No database needed.
import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { createRng, generateBox } from "@/server/boxes/generate";
import { clueFileSchema, type ClueDefinition } from "@/shared/clues";
import {
  DEFAULT_BOX_SIZE,
  CLUE_DRAW_COUNTS,
  DEFAULT_RARITY_RATES_BP,
  DEFAULT_RARITY_VALUE_RANGES,
  ITEM_RARITIES,
  type ItemRarity,
} from "@/shared/game-constants";
import type { ItemDefinition } from "@/shared/items";
import { ClueConfigError, parseClueFile } from "./definitions";
import { drawGameClues } from "./draw";
import { buildClue, ClueTemplateError, type ClueContext } from "./evaluate";
import { estimateBoxValue, widenValueRanges } from "@/shared/estimate";
import { simulateEstimatePrior } from "@/server/boxes/prior";
import type { ClueContent } from "@/shared/clues";

const FILE = "src/config/clues.json";
const SCHEMA_FILE = "src/config/clues.schema.json";
const BOXES = 300;
/** Players simulated per game, for the personal purchase offers. */
const PLAYERS = ["p1", "p2", "p3", "p4"];

const schema = z.toJSONSchema(clueFileSchema, { io: "input", unrepresentable: "any" });
await writeFile(SCHEMA_FILE, `${JSON.stringify(schema, null, 2)}\n`);

let definitions: ClueDefinition[];
try {
  definitions = parseClueFile(JSON.parse(await readFile(FILE, "utf8")));
} catch (err) {
  console.error(err instanceof ClueConfigError || err instanceof SyntaxError ? err.message : err);
  process.exit(1);
}

const problems: string[] = [];

// The largest draw needs enough clues to fill it.
const largestDraw = Math.max(...Object.values(CLUE_DRAW_COUNTS));
if (definitions.length < largestDraw) {
  problems.push(`Only ${definitions.length} clue(s); a single draw needs ${largestDraw}`);
}

// A stand-in catalog with the seeded category names (category_count params refer to names).
// Multipliers as in the admin seed (seed/seed.json), so the estimate check covers them.
const categories = (
  [
    ["Food", 6_000],
    ["Jewelry", 15_000],
    ["Household Goods", 9_000],
    ["Electronics", 12_000],
  ] as const
).map(([name, valueMultiplierBp]) => ({ id: name, name, iconUrl: null, valueMultiplierBp }));
const estimateCatalog = categories.map((c) => ({ name: c.name, multiplierBp: c.valueMultiplierBp }));
const standIn = (
  category: (typeof categories)[number],
  n: number,
  rarities: ItemRarity[] = [...ITEM_RARITIES],
  fixedPrice: number | null = null,
): ItemDefinition => ({
  id: `${category.id}-${n}`,
  name: `${category.name} item ${n}`,
  categoryId: category.id,
  imageUrl: null,
  category,
  enabled: true,
  categoryEnabled: true,
  rarities,
  fixedPrice,
});
const byName = (name: string) => categories.find((c) => c.name === name)!;
const catalog: ItemDefinition[] = [
  ...categories.flatMap((category) => [1, 2, 3].map((n) => standIn(category, n))),
  // Admin item settings the estimate must still be right about: fixed prices outside their rarities' ranges
  // (far below a Z, far above a C) and an item limited to the top rarities.
  standIn(byName("Food"), 4, ["S", "Z"], 15),
  standIn(byName("Jewelry"), 4, ["C"], 9_000),
  standIn(byName("Electronics"), 4, ["A", "S"]),
];
// Stand-in collections (section 7.12) mixing categories, for the collection clues and filters.
const collections: ClueContext["collections"] = [
  { id: "c1", name: "Treasures", minItems: 2, itemIds: ["Jewelry-1", "Jewelry-2", "Electronics-3", "Food-4"] },
  { id: "c2", name: "Kitchen", minItems: 1, itemIds: ["Food-1", "Food-2", "Household Goods-1", "Household Goods-2"] },
  { id: "c3", name: "Gadgets", minItems: 3, itemIds: ["Electronics-1", "Electronics-2", "Electronics-4", "Household Goods-3"] },
];

// What players get: the rarity ranges widened for the fixed prices (modelValueRanges).
const estimateRanges = widenValueRanges(
  DEFAULT_RARITY_VALUE_RANGES,
  catalog.map((i) => ({ rarities: i.rarities, fixedPrice: i.fixedPrice, multiplierBp: i.category.valueMultiplierBp })),
);

// Typical-box ranges from other seeds than the boxes tested below.
const prior = simulateEstimatePrior({
  catalog,
  rates: DEFAULT_RARITY_RATES_BP,
  valueRanges: DEFAULT_RARITY_VALUE_RANGES,
  size: DEFAULT_BOX_SIZE,
  firstSeed: 1_000_000,
});

const applicable = new Map<string, number>(definitions.map((d) => [d.id, 0]));
let totalBoxValue = 0;
/** Value estimates from a whole game's clues: must always contain the true value. */
const estimates = {
  checked: 0,
  /** Per subset label: summed range width as a share of the box value, and how often the likely range missed. */
  guaranteedWidth: new Map<string, number>(),
  likelyWidth: new Map<string, number>(),
  likelyMisses: new Map<string, number>(),
};
const shortDraws = new Map<string, number>();
for (let seed = 1; seed <= BOXES; seed++) {
  const box = generateBox({
    catalog,
    rates: DEFAULT_RARITY_RATES_BP,
    valueRanges: DEFAULT_RARITY_VALUE_RANGES,
    size: DEFAULT_BOX_SIZE,
    seed,
  });
  const ctx: ClueContext = { box, categories, collections };
  totalBoxValue += box.totalValue;
  for (const def of definitions) {
    try {
      if (buildClue(def, ctx, createRng(seed))) applicable.set(def.id, applicable.get(def.id)! + 1);
    } catch (err) {
      if (!(err instanceof ClueTemplateError)) throw err;
      if (!problems.includes(err.message)) problems.push(err.message);
    }
  }
  if (problems.length === 0) {
    // The estimate must hold for any set of known clues: try all applicable clues, and a few random subsets.
    const all = definitions.map((d) => buildClue(d, ctx, createRng(seed))).filter((c): c is ClueContent => c !== null);
    const pickRng = createRng(seed * 7919);
    const subsets = [all, ...[3, 6, 12].map((n) => [...all].sort(() => pickRng() - 0.5).slice(0, n))];
    for (const clues of subsets) {
      const known = clues.map((c) => ({ kind: c.kind, variant: c.variant ?? "default", values: c.values }));
      const e = estimateBoxValue(known, estimateRanges, estimateCatalog, box.width * box.height, prior);
      estimates.checked++;
      const label = clues === all ? "every clue" : `${clues.length} clues`;
      const add = (m: Map<string, number>, v: number) => m.set(label, (m.get(label) ?? 0) + v);
      const width = (r: { min: number; max: number }) => (r.max - r.min) / Math.max(1, box.totalValue);
      add(estimates.guaranteedWidth, width(e.guaranteed.total));
      add(estimates.likelyWidth, width(e.likely!.total));
      const t = e.likely!.total;
      add(estimates.likelyMisses, box.totalValue < t.min || box.totalValue > t.max ? 1 : 0);
      // The guaranteed range must never miss.
      const off = [
        ["total", e.guaranteed.total, box.totalValue],
        ["items", e.guaranteed.items, box.totalItemValue],
        ["cash", e.guaranteed.cash, box.cashValue],
      ] as const;
      for (const [name, r, actual] of off) {
        if (actual < r.min || actual > r.max) {
          const msg = `Value estimate (${name}) misses: box seed ${seed} has ${actual}, estimate ${r.min}–${r.max} from ${clues.length} clues (${clues.map((c) => c.definitionId).join(", ")})`;
          if (problems.length < 20) problems.push(msg);
        }
      }
    }
    for (const step of drawGameClues(definitions, ctx, createRng(seed), PLAYERS)) {
      const draws = step.phase === "personal_purchase" ? step.offers.map((o) => o.clues) : [step.clues];
      if (draws.some((clues) => clues.length < CLUE_DRAW_COUNTS[step.phase])) {
        const key = `round ${step.round} ${step.phase}`;
        shortDraws.set(key, (shortDraws.get(key) ?? 0) + 1);
      }
    }
  }
}

console.log(`${definitions.length} clues in ${FILE}; JSON Schema written to ${SCHEMA_FILE}.`);
const avgBox = totalBoxValue / BOXES;
const money = new Intl.NumberFormat("en-US");
console.log(
  `Tried against ${BOXES} generated boxes (default rates and value ranges, ${PLAYERS.length} players); ` +
    `average box value ${money.format(Math.round(avgBox))}.`,
);
console.log("  applies    price  (% of avg box)  id");
for (const def of definitions) {
  const pct = Math.round((applicable.get(def.id)! / BOXES) * 100);
  const share = ((def.price / avgBox) * 100).toFixed(1);
  console.log(
    `  ${`${pct}%`.padStart(7)}  ${money.format(def.price).padStart(7)}  ${`${share}%`.padStart(14)}  ${def.id}`,
  );
}
console.log(`Value estimate, ${estimates.checked} estimates (range width as a share of the box value, averaged):`);
for (const [label, w] of estimates.likelyWidth) {
  const g = estimates.guaranteedWidth.get(label)!;
  const hit = 100 - (estimates.likelyMisses.get(label)! / BOXES) * 100;
  console.log(
    `  ${label.padEnd(10)}  likely ${`${Math.round((w / BOXES) * 100)}%`.padStart(5)} wide, holds the value in ${hit.toFixed(1)}% of boxes;` +
      `  guaranteed ${Math.round((g / BOXES) * 100)}% wide`,
  );
}
for (const [step, n] of shortDraws) {
  console.log(`Note: ${step} drew fewer clues than needed in ${n} of ${BOXES} games (not enough unused clues apply).`);
}

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log("OK");
