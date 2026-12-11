"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ItemFormDialog } from "@/components/items/item-form-dialog";
import Link from "next/link";
import { CategoryIcon, ItemImage } from "@/components/items/item-image";
import { RarityBadge } from "@/components/items/item-visuals";
import { ITEM_RARITIES, type ItemRarity } from "@/shared/game-constants";
import { categoriesApi, itemsApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ItemCategory } from "@/shared/categories";
import type { ItemDefinition } from "@/shared/items";

/** A category id, or "all". */
type CategoryFilter = string;

type SortOrder = "name" | "rarity-desc" | "rarity-asc";

/** A rarity the item must allow, or "all". */
type RarityFilter = ItemRarity | "all";

const RARITY_FILTER_ITEMS: { value: RarityFilter; label: string }[] = [
  { value: "all", label: "All rarities" },
  ...ITEM_RARITIES.map((r) => ({ value: r, label: `Can be ${r}` })),
];

const SORT_ITEMS: { value: SortOrder; label: string }[] = [
  { value: "name", label: "Sort by name" },
  { value: "rarity-desc", label: "Rarity: highest first" },
  { value: "rarity-asc", label: "Rarity: lowest first" },
];

/** Where an item's allowed rarities start and end (0 = C … 4 = Z). */
function rarityBounds(item: ItemDefinition): { low: number; high: number } {
  const ranks = item.rarities.map((r) => ITEM_RARITIES.indexOf(r));
  return { low: Math.min(...ranks), high: Math.max(...ranks) };
}

/**
 * Highest first: by the highest rarity the item can get, then its lowest (items limited to the top rarities come
 * before items that can be anything). Lowest first mirrors it. Ties by name.
 */
function compareItems(order: SortOrder): (a: ItemDefinition, b: ItemDefinition) => number {
  const byName = (a: ItemDefinition, b: ItemDefinition) => a.name.localeCompare(b.name);
  if (order === "name") return byName;
  return (a, b) => {
    const x = rarityBounds(a);
    const y = rarityBounds(b);
    const diff = order === "rarity-desc" ? y.high - x.high || y.low - x.low : x.low - y.low || x.high - y.high;
    return diff || byName(a, b);
  };
}

export function ItemCatalog() {
  const [items, setItems] = useState<ItemDefinition[] | null>(null);
  const [categories, setCategories] = useState<ItemCategory[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [sort, setSort] = useState<SortOrder>("name");
  const [rarity, setRarity] = useState<RarityFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ItemDefinition | null>(null);
  const [deleting, setDeleting] = useState<ItemDefinition | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  /** Items whose enabled switch is saving. */
  const [toggling, setToggling] = useState<ReadonlySet<string>>(new Set());

  const [loadError, setLoadError] = useState<string | null>(null);

  /** Fetches the catalog and categories; returns a cancel function so stale responses are ignored. */
  const load = useCallback(() => {
    let cancelled = false;
    Promise.all([itemsApi.list(), categoriesApi.list()]).then(
      ([data, cats]) => {
        if (cancelled) return;
        setItems(data);
        setCategories(cats);
        setLoadError(null);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load items");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items ?? [])
      .filter(
        (i) =>
          (category === "all" || i.categoryId === category) &&
          (rarity === "all" || i.rarities.includes(rarity)) &&
          (!q || i.name.toLowerCase().includes(q)),
      )
      .sort(compareItems(sort));
  }, [items, search, category, rarity, sort]);

  const categoryFilterItems = useMemo(
    () => [{ value: "all", label: "All categories" }, ...categories.map((c) => ({ value: c.id, label: c.name }))],
    [categories],
  );

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(item: ItemDefinition) {
    setEditing(item);
    setFormOpen(true);
  }

  /** Turns an item on or off; the switch shows the new state while it saves and goes back if saving fails. */
  async function setEnabled(item: ItemDefinition, enabled: boolean) {
    const patch = (on: boolean) =>
      setItems((prev) => prev?.map((i) => (i.id === item.id ? { ...i, enabled: on } : i)) ?? prev);
    patch(enabled);
    setToggling((prev) => new Set(prev).add(item.id));
    try {
      await itemsApi.setEnabled(item.id, enabled);
    } catch (err) {
      patch(!enabled);
      toast.error(err instanceof Error ? err.message : "Could not update the item");
    } finally {
      setToggling((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeletePending(true);
    try {
      await itemsApi.remove(deleting.id);
      toast.success(`Deleted "${deleting.name}"`);
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete the item");
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Item catalog</CardTitle>
        <CardDescription>
          {items
            ? `${items.length} item${items.length === 1 ? "" : "s"}, ${items.filter((i) => i.enabled && i.categoryEnabled).length} in play. Box generation only draws enabled items in enabled categories.`
            : loadError
              ? "Failed to load"
              : "Loading…"}
        </CardDescription>
        <CardAction>
          <Button onClick={openCreate} disabled={items !== null && categories.length === 0}>
            <PlusIcon /> New item
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Search by name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="sm:max-w-xs"
          />
          <Select items={categoryFilterItems} value={category} onValueChange={(v) => setCategory(v ?? "all")}>
            <SelectTrigger className="sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categoryFilterItems.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            items={RARITY_FILTER_ITEMS}
            value={rarity}
            onValueChange={(v) => setRarity((v as RarityFilter | null) ?? "all")}
          >
            <SelectTrigger className="sm:w-40" aria-label="Filter by rarity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RARITY_FILTER_ITEMS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.value === "all" ? o.label : <RarityBadge rarity={o.value} />}
                  {o.value !== "all" && o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select items={SORT_ITEMS} value={sort} onValueChange={(v) => setSort((v as SortOrder | null) ?? "name")}>
            <SelectTrigger className="sm:w-52" aria-label="Sort items">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_ITEMS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {items && (
          <p className="-mt-1 text-sm text-muted-foreground tabular-nums" aria-live="polite">
            {visible.length === items.length
              ? `${items.length} item${items.length === 1 ? "" : "s"}`
              : `Showing ${visible.length} of ${items.length} items`}
            {" · "}
            {visible.filter((i) => i.enabled && i.categoryEnabled).length} in play
          </p>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Rarities</TableHead>
              <TableHead className="text-right">Fixed price</TableHead>
              <TableHead className="w-24">Enabled</TableHead>
              <TableHead className="w-24 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  {items === null
                    ? (loadError ?? "Loading…")
                    : categories.length === 0
                      ? (
                          <>
                            Items need a category.{" "}
                            <Link href="/admin/categories" className="underline underline-offset-4">
                              Create a category
                            </Link>{" "}
                            first.
                          </>
                        )
                      : items.length === 0
                      ? "No items yet. Create the first one."
                      : "No items match the filters."}
                </TableCell>
              </TableRow>
            ) : (
              visible.map((item) => (
                <TableRow key={item.id} className={cn(!(item.enabled && item.categoryEnabled) && "text-muted-foreground")}>
                  <TableCell className="font-medium">
                    <span className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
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
                    <span className="flex items-center gap-2">
                      <CategoryIcon category={item.category} iconClassName="text-muted-foreground" />
                      {item.category.name}
                      {!item.categoryEnabled && (
                        <Badge variant="outline" title="Its category is disabled: the item isn't drawn until it's enabled">
                          category off
                        </Badge>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>
                    {item.rarities.length === ITEM_RARITIES.length ? (
                      <span className="text-muted-foreground">All</span>
                    ) : (
                      <span className="flex gap-1">
                        {item.rarities.map((r) => (
                          <RarityBadge key={r} rarity={r} />
                        ))}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.fixedPrice === null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      item.fixedPrice.toLocaleString("en")
                    )}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={item.enabled}
                      disabled={toggling.has(item.id)}
                      onCheckedChange={(on) => setEnabled(item, on)}
                      aria-label={`${item.enabled ? "Disable" : "Enable"} ${item.name}`}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`}>
                      <PencilIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleting(item)}
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2Icon className="text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>

      <ItemFormDialog
        open={formOpen}
        item={editing}
        categories={categories}
        onOpenChange={setFormOpen}
        onSaved={() => load()}
      />

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{deleting?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the item from the catalog. Items already placed in a mystery box cannot be deleted; turn
              them off instead to keep them out of new boxes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete} disabled={deletePending}>
              {deletePending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
