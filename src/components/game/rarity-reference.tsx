"use client";

// Reference card: the value range of each rarity, from the settings this game's box was generated with.
import { RarityBadge } from "@/components/items/item-visuals";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import { ITEM_RARITIES } from "@/shared/game-constants";
import type { RarityValueRanges } from "@/shared/rarity-value-ranges";

export function RarityReferenceCard({ valueRanges }: { valueRanges: RarityValueRanges }) {
  const { t, n } = useI18n();
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{t.rarityReference.title}</CardTitle>
        <CardDescription>{t.rarityReference.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-1.5 text-sm">
          {/* Highest rarity first: Z, S, A, B, C */}
          {[...ITEM_RARITIES].reverse().map((rarity) => (
            <li key={rarity} className="flex items-center gap-2">
              <RarityBadge rarity={rarity} />
              <span className="ml-auto tabular-nums">
                {n(valueRanges[rarity].min)} – {n(valueRanges[rarity].max)}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
