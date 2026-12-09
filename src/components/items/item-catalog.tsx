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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ItemFormDialog } from "@/components/items/item-form-dialog";
import Link from "next/link";
import { CategoryIcon, ItemImage } from "@/components/items/item-image";
import { categoriesApi, itemsApi } from "@/lib/api";
import type { ItemCategory } from "@/shared/categories";
import type { ItemDefinition } from "@/shared/items";

/** A category id, or "all". */
type CategoryFilter = string;

export function ItemCatalog() {
  const [items, setItems] = useState<ItemDefinition[] | null>(null);
  const [categories, setCategories] = useState<ItemCategory[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ItemDefinition | null>(null);
  const [deleting, setDeleting] = useState<ItemDefinition | null>(null);
  const [deletePending, setDeletePending] = useState(false);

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
    return (items ?? []).filter(
      (i) => (category === "all" || i.categoryId === category) && (!q || i.name.toLowerCase().includes(q)),
    );
  }, [items, search, category]);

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
          {items ? `${items.length} item${items.length === 1 ? "" : "s"}` : loadError ? "Failed to load" : "Loading…"}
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
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="w-24 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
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
                <TableRow key={item.id}>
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
                    </span>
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
              This removes the item from the catalog. Items already placed in a mystery box cannot be deleted.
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
