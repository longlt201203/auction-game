"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ListChecksIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CollectionFormDialog } from "@/components/collections/collection-form-dialog";
import { CollectionItemsDialog } from "@/components/collections/collection-items-dialog";
import { CollectionCover, ItemImage } from "@/components/items/item-image";
import { collectionsApi, itemsApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ItemCollection } from "@/shared/collections";
import type { ItemDefinition } from "@/shared/items";

/** Item thumbnails shown per collection in the list. */
const PREVIEW_COUNT = 6;

export function CollectionManager() {
  const [collections, setCollections] = useState<ItemCollection[] | null>(null);
  const [items, setItems] = useState<ItemDefinition[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ItemCollection | null>(null);
  const [picking, setPicking] = useState<ItemCollection | null>(null);
  const [deleting, setDeleting] = useState<ItemCollection | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  /** Fetches collections and the catalog; returns a cancel function so stale responses are ignored. */
  const load = useCallback(() => {
    let cancelled = false;
    Promise.all([collectionsApi.list(), itemsApi.list()]).then(
      ([c, i]) => {
        if (cancelled) return;
        setCollections(c);
        setItems(i);
        setLoadError(null);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load collections");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);

  const itemsById = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);

  /** Puts a saved collection in the list, keeping it sorted by name. */
  function upsert(saved: ItemCollection) {
    setCollections((prev) =>
      [...(prev ?? []).filter((c) => c.id !== saved.id), saved].sort((a, b) =>
        a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
      ),
    );
  }

  function openForm(collection: ItemCollection | null) {
    setEditing(collection);
    setFormOpen(true);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeletePending(true);
    try {
      await collectionsApi.remove(deleting.id);
      toast.success(`Deleted "${deleting.name}"`);
      setCollections((prev) => prev?.filter((c) => c.id !== deleting.id) ?? prev);
      setDeleting(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete the collection");
    } finally {
      setDeletePending(false);
    }
  }

  const loading = collections === null || items === null;

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Collections</CardTitle>
        <CardDescription>
          {collections
            ? `${collections.length} collection${collections.length === 1 ? "" : "s"}. A collection groups catalog items from any category; an item can be in several collections.`
            : (loadError ?? "Loading…")}
        </CardDescription>
        <CardAction>
          <Button onClick={() => openForm(null)}>
            <PlusIcon /> New collection
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Bonus / item</TableHead>
              <TableHead className="text-right">Min. items</TableHead>
              <TableHead>Items</TableHead>
              <TableHead className="w-32 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading || collections.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  {loading ? (loadError ?? "Loading…") : "No collections yet. Create the first one."}
                </TableCell>
              </TableRow>
            ) : (
              collections.map((collection) => {
                const members = collection.itemIds.flatMap((id) => itemsById.get(id) ?? []);
                return (
                  <TableRow key={collection.id}>
                    <TableCell className="font-medium">
                      <span className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
                          <CollectionCover
                            collection={collection}
                            className="size-full"
                            iconClassName="size-4 text-muted-foreground"
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate">{collection.name}</span>
                          {collection.description && (
                            <span className="block max-w-md truncate text-xs font-normal text-muted-foreground">
                              {collection.description}
                            </span>
                          )}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">+{collection.bonusPerItemBp / 100}%</TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        collection.minItems > collection.itemIds.length && "text-amber-400",
                      )}
                      title={
                        collection.minItems > collection.itemIds.length
                          ? "More than the collection has: it can never pay"
                          : undefined
                      }
                    >
                      {collection.minItems}
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span className="w-10 tabular-nums">{members.length}</span>
                        <span className="flex -space-x-1.5">
                          {members.slice(0, PREVIEW_COUNT).map((item) => (
                            <span
                              key={item.id}
                              title={item.name}
                              className="flex size-7 items-center justify-center overflow-hidden rounded-full border-2 border-card bg-muted"
                            >
                              <ItemImage
                                imageUrl={item.imageUrl}
                                category={item.category}
                                name={item.name}
                                className="size-full object-cover"
                                iconClassName="size-3.5 text-muted-foreground"
                              />
                            </span>
                          ))}
                        </span>
                        {members.length > PREVIEW_COUNT && (
                          <span className="text-xs text-muted-foreground">+{members.length - PREVIEW_COUNT}</span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setPicking(collection)}
                        aria-label={`Choose the items in ${collection.name}`}
                        title="Choose items"
                      >
                        <ListChecksIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openForm(collection)}
                        aria-label={`Edit ${collection.name}`}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleting(collection)}
                        aria-label={`Delete ${collection.name}`}
                      >
                        <Trash2Icon className="text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </CardContent>

      <CollectionFormDialog
        open={formOpen}
        collection={editing}
        onOpenChange={setFormOpen}
        onSaved={(saved, created) => {
          upsert(saved);
          // A new collection is empty: go straight to choosing its items.
          if (created) setPicking(saved);
        }}
      />

      <CollectionItemsDialog
        collection={picking}
        items={items ?? []}
        onOpenChange={(open) => !open && setPicking(null)}
        onSaved={upsert}
      />

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{deleting?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the collection. Its {deleting?.itemIds.length ?? 0} item(s) stay in the catalog.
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
