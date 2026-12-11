"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ItemImage } from "@/components/items/item-image";
import { RarityBadge } from "@/components/items/item-visuals";
import { collectionsApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ItemCollection } from "@/shared/collections";
import { ITEM_RARITIES, type ItemRarity } from "@/shared/game-constants";
import type { ItemDefinition } from "@/shared/items";

type Membership = "all" | "in" | "out";

const MEMBERSHIP_ITEMS: { value: Membership; label: string }[] = [
  { value: "all", label: "All items" },
  { value: "in", label: "In the collection" },
  { value: "out", label: "Not in the collection" },
];

const RARITY_ITEMS: { value: ItemRarity | "all"; label: string }[] = [
  { value: "all", label: "All rarities" },
  ...ITEM_RARITIES.map((r) => ({ value: r, label: `Can be ${r}` })),
];

/** Picks a collection's items from the whole catalog; saves them all at once. */
export function CollectionItemsDialog({
  collection,
  items,
  onOpenChange,
  onSaved,
}: {
  /** The collection being edited; null = closed. */
  collection: ItemCollection | null;
  items: ItemDefinition[];
  onOpenChange: (open: boolean) => void;
  onSaved: (collection: ItemCollection) => void;
}) {
  return (
    <Dialog open={collection !== null} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent className="flex max-h-[min(48rem,calc(100dvh-2rem))] flex-col sm:max-w-3xl">
        {collection && (
          <ItemsPicker
            key={collection.id}
            collection={collection}
            items={items}
            onSaved={(saved) => {
              onSaved(saved);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ItemsPicker({
  collection,
  items,
  onSaved,
}: {
  collection: ItemCollection;
  items: ItemDefinition[];
  onSaved: (collection: ItemCollection) => void;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(collection.itemIds));
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [rarity, setRarity] = useState<ItemRarity | "all">("all");
  const [membership, setMembership] = useState<Membership>("all");
  const [saving, setSaving] = useState(false);

  const categoryItems = useMemo(() => {
    const byId = new Map(items.map((i) => [i.category.id, i.category.name]));
    return [
      { value: "all", label: "All categories" },
      ...[...byId].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
    ];
  }, [items]);

  const original = useMemo(() => new Set(collection.itemIds), [collection.itemIds]);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter(
        (i) =>
          (category === "all" || i.category.id === category) &&
          (rarity === "all" || i.rarities.includes(rarity)) &&
          (membership === "all" || (membership === "in") === original.has(i.id)) &&
          (!q || i.name.toLowerCase().includes(q)),
      )
      .sort((a, b) => a.category.name.localeCompare(b.category.name) || a.name.localeCompare(b.name));
  }, [items, search, category, rarity, membership, original]);

  const added = [...selected].filter((id) => !original.has(id)).length;
  const removed = [...original].filter((id) => !selected.has(id)).length;
  const visibleSelected = visible.filter((i) => selected.has(i.id)).length;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function setVisible(on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const i of visible) {
        if (on) next.add(i.id);
        else next.delete(i.id);
      }
      return next;
    });
  }

  async function save() {
    setSaving(true);
    try {
      // Ids of items deleted meanwhile are dropped, not sent.
      const known = new Set(items.map((i) => i.id));
      const saved = await collectionsApi.setItems(
        collection.id,
        [...selected].filter((id) => known.has(id)),
      );
      toast.success(`Saved "${saved.name}": ${saved.itemIds.length} item${saved.itemIds.length === 1 ? "" : "s"}`);
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the collection's items");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Items in &ldquo;{collection.name}&rdquo;</DialogTitle>
        <DialogDescription>
          Tick the items that belong to the collection, then save. Filters only change what&apos;s listed, not what&apos;s
          ticked.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          placeholder="Search by name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-56"
          autoFocus
        />
        <Select items={categoryItems} value={category} onValueChange={(v) => setCategory(v ?? "all")}>
          <SelectTrigger className="sm:w-44" aria-label="Filter by category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {categoryItems.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          items={RARITY_ITEMS}
          value={rarity}
          onValueChange={(v) => setRarity((v as ItemRarity | "all" | null) ?? "all")}
        >
          <SelectTrigger className="sm:w-36" aria-label="Filter by rarity">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RARITY_ITEMS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          items={MEMBERSHIP_ITEMS}
          value={membership}
          onValueChange={(v) => setMembership((v as Membership | null) ?? "all")}
        >
          <SelectTrigger className="sm:w-48" aria-label="Filter by membership">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MEMBERSHIP_ITEMS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground tabular-nums">
          {visible.length === items.length ? `${items.length} items` : `Showing ${visible.length} of ${items.length}`}
          {" · "}
          {visibleSelected} ticked
        </span>
        <span className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setVisible(true)}
            disabled={visible.length === 0 || visibleSelected === visible.length}
          >
            Tick all shown
          </Button>
          <Button size="sm" variant="outline" onClick={() => setVisible(false)} disabled={visibleSelected === 0}>
            Untick all shown
          </Button>
        </span>
      </div>

      <ul className="-mx-1 min-h-40 flex-1 overflow-y-auto rounded-lg border" aria-label="Catalog items">
        {visible.length === 0 ? (
          <li className="flex h-24 items-center justify-center text-sm text-muted-foreground">
            No items match the filters.
          </li>
        ) : (
          visible.map((item) => {
            const on = selected.has(item.id);
            const playable = item.enabled && item.categoryEnabled;
            return (
              <li key={item.id} className="border-b last:border-b-0">
                <label
                  className={cn(
                    "flex cursor-pointer items-center gap-3 px-3 py-1.5 text-sm hover:bg-muted/50",
                    on && "bg-primary/10",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(item.id)}
                    className="size-4 shrink-0 accent-primary"
                  />
                  <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/40">
                    <ItemImage
                      imageUrl={item.imageUrl}
                      category={item.category}
                      name={item.name}
                      className="size-full"
                      iconClassName="size-4 text-muted-foreground"
                    />
                  </span>
                  <span className={cn("min-w-0 flex-1 truncate font-medium", !playable && "text-muted-foreground")}>
                    {item.name}
                    {!playable && <span className="ml-2 text-xs font-normal">(disabled)</span>}
                  </span>
                  <span className="hidden truncate text-muted-foreground sm:block sm:w-40">{item.category.name}</span>
                  <span className="flex w-24 shrink-0 justify-end gap-0.5">
                    {item.rarities.length === ITEM_RARITIES.length ? (
                      <span className="text-xs text-muted-foreground">Any</span>
                    ) : (
                      item.rarities.map((r) => <RarityBadge key={r} rarity={r} />)
                    )}
                  </span>
                </label>
              </li>
            );
          })
        )}
      </ul>

      <DialogFooter showCloseButton className="items-center sm:justify-between">
        <span className="text-sm text-muted-foreground tabular-nums">
          {selected.size} item{selected.size === 1 ? "" : "s"} ticked
          {(added > 0 || removed > 0) && ` (+${added} / −${removed})`}
        </span>
        <Button onClick={save} disabled={saving || (added === 0 && removed === 0)}>
          {saving ? "Saving…" : "Save items"}
        </Button>
      </DialogFooter>
    </>
  );
}
