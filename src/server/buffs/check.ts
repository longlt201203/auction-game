// `bun run buffs:check`: validates src/config/buffs.json and applies every item buff to generated boxes, reporting
// how often it changes something and what it adds on average next to its price. Rule buffs depend on how the game
// is played (who wins, at what price), so only the ones paid from the box's value (box_value_share) get an
// average; the others are listed with "in play".
import buffsFile from "@/config/buffs.json";
import { createRng, generateBox } from "@/server/boxes/generate";
import {
  DEFAULT_BOX_SIZE,
  DEFAULT_RARITY_RATES_BP,
  DEFAULT_RARITY_VALUE_RANGES,
  ITEM_RARITIES,
} from "@/shared/game-constants";
import type { ItemDefinition } from "@/shared/items";
import { isItemBuff } from "@/shared/buffs";
import { applyBuffs } from "./apply";
import { BuffConfigError, buffContent, parseBuffFile } from "./definitions";

const BOXES = 500;

let definitions;
try {
  definitions = parseBuffFile(buffsFile);
} catch (err) {
  if (err instanceof BuffConfigError) {
    console.error(err.message);
    process.exit(1);
  }
  throw err;
}

// The same stand-in catalog as clues:check (seeded category names and multipliers).
const categories = (
  [
    ["Food", 6_000],
    ["Jewelry", 15_000],
    ["Household Goods", 9_000],
    ["Electronics", 12_000],
  ] as const
).map(([name, valueMultiplierBp]) => ({ id: name, name, iconUrl: null, valueMultiplierBp }));
const catalog: ItemDefinition[] = categories.flatMap((category) =>
  [1, 2, 3].map((n) => ({ id: `${category.id}-${n}`, name: `${category.name} item ${n}`, categoryId: category.id, imageUrl: null, category, enabled: true, categoryEnabled: true, rarities: [...ITEM_RARITIES], fixedPrice: null })),
);

const problems: string[] = [];
const stats = new Map(definitions.map((d) => [d.id, { hits: 0, bonus: 0 }]));
let boxValue = 0;
for (let seed = 1; seed <= BOXES; seed++) {
  const box = generateBox({
    catalog,
    rates: DEFAULT_RARITY_RATES_BP,
    valueRanges: DEFAULT_RARITY_VALUE_RANGES,
    size: DEFAULT_BOX_SIZE,
    seed,
  });
  boxValue += box.totalValue;
  for (const def of definitions) {
    const content = buffContent(def);
    const s = stats.get(def.id)!;
    if (!isItemBuff(content)) {
      if (content.kind === "box_value_share") {
        s.hits++;
        s.bonus += Math.floor((box.totalValue * content.params.percent) / 100);
      }
      continue;
    }
    const { items, results, bonus } = applyBuffs(box, [content], DEFAULT_RARITY_VALUE_RANGES, createRng(seed));
    if (results[0].effects.length > 0) s.hits++;
    s.bonus += bonus;
    if (bonus < 0) problems.push(`"${def.id}" lowered the box value (seed ${seed})`);
    const moved = items.some((i, k) => i.x !== box.items[k].x || i.y !== box.items[k].y || i.width !== box.items[k].width);
    if (moved) problems.push(`"${def.id}" moved or resized an item (seed ${seed})`);
  }
}

const fmt = (v: number) => Math.round(v).toLocaleString("en");
console.log(`${definitions.length} buffs, ${BOXES} boxes (average box value ${fmt(boxValue / BOXES)})`);
console.log("  applies   avg bonus      price  id");
for (const def of definitions) {
  const s = stats.get(def.id)!;
  const known = def.kind === "box_value_share" || isItemBuff(buffContent(def));
  const applies = known ? `${Math.round((s.hits / BOXES) * 100)}%` : "in play";
  const bonus = known ? fmt(s.bonus / BOXES) : "—";
  console.log(`  ${applies.padStart(7)}  ${bonus.padStart(10)}  ${fmt(def.price).padStart(9)}  ${def.id}`);
}
if (problems.length > 0) {
  console.error(problems.slice(0, 20).join("\n"));
  process.exit(1);
}
console.log("OK");
