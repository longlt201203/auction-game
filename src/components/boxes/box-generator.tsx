"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { DicesIcon, PlayIcon, RefreshCwIcon, SquareIcon } from "lucide-react";
import { toast } from "sonner";
import { MysteryBoxGrid } from "@/components/boxes/mystery-box-grid";
import { useBoxReveal } from "@/components/boxes/use-box-reveal";
import { useCollectionReveal } from "@/components/game/results-collections";
import { useRevealSounds } from "@/components/game/use-game-sounds";
import { CluePreview } from "@/components/clues/clue-preview";
import { ItemImage } from "@/components/items/item-image";
import { RarityBadge } from "@/components/items/item-visuals";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { boxesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { BoxPreview } from "@/shared/boxes";
import type { BoxSale } from "@/shared/game";
import { ITEM_RARITIES } from "@/shared/game-constants";
import { formatRateBp } from "@/shared/rarity-rates";

const numberFormat = new Intl.NumberFormat("en-US");

export function BoxGenerator() {
  const [box, setBox] = useState<BoxPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Starts true: the first box is requested on mount.
  const [pending, setPending] = useState(true);
  const [seedInput, setSeedInput] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  // Non-zero while the end-of-game opening is playing; a new value replays it from the start.
  const [revealRun, setRevealRun] = useState(0);

  /** Requests a box and applies the result; returns a cancel function so a stale response is ignored. */
  const fetchBox = useCallback((seed?: number) => {
    let cancelled = false;
    boxesApi.preview(seed).then(
      (result) => {
        if (cancelled) return;
        setBox(result);
        setSeedInput(String(result.seed));
        setSelected(null);
        setRevealRun(0);
        setError(null);
        setPending(false);
      },
      (err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Could not generate a box";
        setError(message);
        toast.error(message);
        setPending(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => fetchBox(), [fetchBox]);

  function generate(seed?: number) {
    setPending(true);
    fetchBox(seed);
  }

  function onSubmitSeed(e: FormEvent) {
    e.preventDefault();
    const seed = Number(seedInput);
    if (!Number.isInteger(seed) || seed < 0 || seed > 4_294_967_295) {
      toast.error("Seed must be a whole number between 0 and 4294967295");
      return;
    }
    generate(seed);
  }

  const stats = useMemo(() => {
    if (!box) return null;
    const usedCells = box.items.reduce((sum, i) => sum + i.width * i.height, 0);
    const byRarity = ITEM_RARITIES.map((rarity) => {
      const list = box.items.filter((i) => i.rarity === rarity);
      return {
        rarity,
        count: list.length,
        value: list.reduce((sum, i) => sum + i.value, 0),
      };
    });
    return { usedCells, fill: usedCells / (box.width * box.height), byRarity };
  }, [box]);

  const itemsByValue = useMemo(
    () =>
      box
        ? box.items
            .map((item, index) => ({ item, index }))
            .sort((a, b) => b.item.value - a.item.value)
        : [],
    [box],
  );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Box generator</CardTitle>
          <CardDescription>
            Preview mystery boxes drawn from the item catalog. Each placed
            item&apos;s rarity, size and value are generated from the rarity
            rates and value ranges. Previews are not saved.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={onSubmitSeed}
            className="flex flex-wrap items-end gap-2"
          >
            <div className="grid gap-2">
              <Label htmlFor="box-seed">Seed</Label>
              <Input
                id="box-seed"
                inputMode="numeric"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="w-44 tabular-nums"
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={pending || seedInput.trim() === ""}
            >
              <RefreshCwIcon /> Generate from seed
            </Button>
            <Button type="button" onClick={() => generate()} disabled={pending}>
              <DicesIcon /> {pending ? "Generating…" : "Random box"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {error && !box && <p className="text-sm text-destructive">{error}</p>}

      {box && stats && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Card>
            <CardContent className="flex flex-col gap-3">
              {revealRun > 0 ? (
                <RevealPreview
                  key={revealRun}
                  box={box}
                  onReplay={() => setRevealRun((r) => r + 1)}
                  onStop={() => setRevealRun(0)}
                />
              ) : (
                <>
                  <div className="mx-auto flex w-full max-w-[42rem] justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setRevealRun(1)}
                      disabled={pending || box.items.length === 0}
                    >
                      <PlayIcon /> Play reveal
                    </Button>
                  </div>
                  <MysteryBoxGrid
                    width={box.width}
                    height={box.height}
                    items={box.items}
                    selectedIndex={selected}
                    onSelect={setSelected}
                    className={cn(
                      "mx-auto max-w-[42rem] transition-opacity",
                      pending && "opacity-60",
                    )}
                  />
                </>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Value</CardTitle>
                <CardDescription>Seed {box.seed}</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">Items</dt>
                  <dd className="text-right tabular-nums">
                    {box.items.length}
                  </dd>
                  <dt className="text-muted-foreground">Space used</dt>
                  <dd className="text-right tabular-nums">
                    {stats.usedCells}/{box.width * box.height} (
                    {Math.round(stats.fill * 100)}%)
                  </dd>
                  <dt className="text-muted-foreground">Item value</dt>
                  <dd className="text-right tabular-nums">
                    {numberFormat.format(box.totalItemValue)}
                  </dd>
                  <dt className="text-muted-foreground">Cash</dt>
                  <dd className="text-right tabular-nums">
                    {box.cashRatioBp > 0
                      ? `${numberFormat.format(box.cashValue)} (${formatRateBp(box.cashRatioBp)})`
                      : "None"}
                  </dd>
                  <dt className="border-t pt-1.5 font-medium">
                    Total box value
                  </dt>
                  <dd className="border-t pt-1.5 text-right font-semibold tabular-nums">
                    {numberFormat.format(box.totalValue)}
                  </dd>
                </dl>
                {box.collectionBonus.collections.length > 0 && (
                  <div className="mt-3 border-t pt-2 text-sm">
                    <p className="mb-1 flex justify-between font-medium">
                      <span>Collection bonus</span>
                      <span className="tabular-nums text-violet-300">
                        +{numberFormat.format(box.collectionBonus.total)}
                      </span>
                    </p>
                    <ul className="flex flex-col gap-0.5 text-muted-foreground">
                      {box.collectionBonus.collections.map((c) => (
                        <li
                          key={c.name}
                          className={cn(
                            "flex justify-between gap-2",
                            !c.active && "opacity-60",
                          )}
                        >
                          <span className="truncate">
                            {c.name}: {c.uniqueItems} item
                            {c.uniqueItems === 1 ? "" : "s"},{" "}
                            {c.active
                              ? `+${c.bonusBp / 100}%`
                              : `needs ${c.minItems}`}
                          </span>
                          <span className="tabular-nums">
                            {c.active
                              ? `+${numberFormat.format(c.amount)}`
                              : "—"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>By rarity</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rarity</TableHead>
                      <TableHead className="text-right">Items</TableHead>
                      <TableHead className="text-right">Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.byRarity.map((r) => (
                      <TableRow
                        key={r.rarity}
                        className={cn(r.count === 0 && "text-muted-foreground")}
                      >
                        <TableCell>
                          <RarityBadge rarity={r.rarity} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.count}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {numberFormat.format(r.value)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Contents</CardTitle>
              <CardDescription>
                Most valuable first. Click a row or a tile to highlight it.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>Rarity</TableHead>
                    <TableHead>Position</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itemsByValue.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="h-16 text-center text-muted-foreground"
                      >
                        The box is empty.
                      </TableCell>
                    </TableRow>
                  ) : (
                    itemsByValue.map(({ item, index }) => (
                      <TableRow
                        key={index}
                        data-state={selected === index ? "selected" : undefined}
                        onClick={() =>
                          setSelected(selected === index ? null : index)
                        }
                        className="cursor-pointer"
                      >
                        <TableCell>
                          <span className="flex items-center gap-2 font-medium">
                            <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/40">
                              <ItemImage
                                imageUrl={item.imageUrl}
                                category={item.category}
                                name={item.name}
                                className="size-full"
                                iconClassName="size-4 text-muted-foreground"
                              />
                            </span>
                            {item.name}
                          </span>
                        </TableCell>
                        <TableCell>
                          <RarityBadge rarity={item.rarity} />
                        </TableCell>
                        <TableCell className="tabular-nums">
                          ({item.x}, {item.y})
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {item.width}×{item.height}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {numberFormat.format(item.value)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {box && (
        <CluePreview
          preview={box.clues}
          className={cn("transition-opacity", pending && "opacity-60")}
        />
      )}
    </div>
  );
}

/** The preview plays the box as sold whole to someone: no buffs, so the collection bonus follows the items. */
const PREVIEW_SALES: BoxSale[] = [
  {
    part: "whole",
    winnerId: "preview",
    amount: 0,
    value: 0,
    lossShare: null,
    buffBonus: 0,
    collectionBonus: 0,
    fee: 0,
  },
];

/**
 * Plays the end-of-game box opening on the previewed box, as players see it: the items (useBoxReveal), then the
 * collection bonus of the whole box (useCollectionReveal), with their sounds. Mounted with a new key for each
 * run, so it always starts from an empty box. No buffs are applied.
 */
function RevealPreview({
  box,
  onReplay,
  onStop,
}: {
  box: BoxPreview;
  onReplay: () => void;
  onStop: () => void;
}) {
  const reveal = useBoxReveal(box.items, { startDelayMs: 400 });
  const collections = useCollectionReveal(
    box.items,
    box.collections,
    PREVIEW_SALES,
    box,
    reveal.done,
  );
  useRevealSounds(box.items, reveal, collections.current);
  const done = reveal.done && collections.done;
  return (
    <>
      <div className="mx-auto flex w-full max-w-[42rem] flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground tabular-nums">
          {collections.current && !collections.done ? (
            <span className="font-medium text-cyan-300">
              Collection: {collections.current.name} +
              {collections.current.bonusBp / 100}%
            </span>
          ) : reveal.done ? (
            `All ${box.items.length} items revealed`
          ) : (
            `Revealing ${reveal.count}/${box.items.length}`
          )}
          {" · "}
          <span className="font-medium text-foreground">
            {numberFormat.format(reveal.revealedValue + collections.bonus)}
          </span>
          {done && collections.bonus > 0 && (
            <span className="text-cyan-300">
              {" "}
              (collection bonus +{numberFormat.format(collections.bonus)})
            </span>
          )}
        </span>
        <span className="flex gap-2">
          {!reveal.done && (
            <Button size="sm" variant="outline" onClick={reveal.skip}>
              Skip
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onReplay}>
            <RefreshCwIcon /> Replay
          </Button>
          <Button size="sm" variant="outline" onClick={onStop}>
            <SquareIcon /> Stop
          </Button>
        </span>
      </div>
      <MysteryBoxGrid
        width={box.width}
        height={box.height}
        items={box.items}
        reveal={reveal}
        buffEffect={collections.current}
        className="mx-auto max-w-[42rem]"
      />
    </>
  );
}
