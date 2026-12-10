// `bun run buffs:check`: validates src/config/buffs.json and applies every buff to generated boxes, reporting how
// often it changes something and what it adds on average next to its price.
import buffsFile from "@/config/buffs.json";
import { createRng, generateBox } from "@/server/boxes/generate";
import { DEFAULT_BOX_SIZE, DEFAULT_RARITY_RATES_BP, DEFAULT_RARITY_VALUE_RANGES } from "@/shared/game-constants";
import type { ItemDefinition } from "@/shared/items";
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
  [1, 2, 3].map((n) => ({ id: `${category.id}-${n}`, name: `${category.name} item ${n}`, categoryId: category.id, imageUrl: null, category })),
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
    const { items, results, bonus } = applyBuffs(box, [buffContent(def)], DEFAULT_RARITY_VALUE_RANGES, createRng(seed));
    const s = stats.get(def.id)!;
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
  console.log(
    `  ${`${Math.round((s.hits / BOXES) * 100)}%`.padStart(7)}  ${fmt(s.bonus / BOXES).padStart(10)}  ${fmt(def.price).padStart(9)}  ${def.id}`,
  );
}
if (problems.length > 0) {
  console.error(problems.slice(0, 20).join("\n"));
  process.exit(1);
}
console.log("OK");
