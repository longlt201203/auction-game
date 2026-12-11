"use client";

import { useCallback, useEffect, useState } from "react";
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
import { Switch } from "@/components/ui/switch";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CategoryFormDialog } from "@/components/categories/category-form-dialog";
import { CategoryIcon } from "@/components/items/item-image";
import { categoriesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ItemCategory } from "@/shared/categories";

export function CategoryManager() {
  const [categories, setCategories] = useState<ItemCategory[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ItemCategory | null>(null);
  const [deleting, setDeleting] = useState<ItemCategory | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  /** Categories whose enabled switch is saving. */
  const [toggling, setToggling] = useState<ReadonlySet<string>>(new Set());

  /** Fetches the categories; returns a cancel function so stale responses are ignored. */
  const load = useCallback(() => {
    let cancelled = false;
    categoriesApi.list().then(
      (data) => {
        if (cancelled) return;
        setCategories(data);
        setLoadError(null);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load categories");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);

  function openForm(category: ItemCategory | null) {
    setEditing(category);
    setFormOpen(true);
  }

  /** Turns a category on or off; the switch shows the new state while it saves and goes back if saving fails. */
  async function setEnabled(category: ItemCategory, enabled: boolean) {
    const patch = (on: boolean) =>
      setCategories((prev) => prev?.map((c) => (c.id === category.id ? { ...c, enabled: on } : c)) ?? prev);
    patch(enabled);
    setToggling((prev) => new Set(prev).add(category.id));
    try {
      await categoriesApi.setEnabled(category.id, enabled);
    } catch (err) {
      patch(!enabled);
      toast.error(err instanceof Error ? err.message : "Could not update the category");
    } finally {
      setToggling((prev) => {
        const next = new Set(prev);
        next.delete(category.id);
        return next;
      });
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeletePending(true);
    try {
      await categoriesApi.remove(deleting.id);
      toast.success(`Deleted "${deleting.name}"`);
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete the category");
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>
          {categories
            ? `${categories.length} categor${categories.length === 1 ? "y" : "ies"}. Box generation picks a category with equal odds among the enabled ones that have enabled items; a disabled category's items are never drawn.`
            : (loadError ?? "Loading…")}
        </CardDescription>
        <CardAction>
          <Button onClick={() => openForm(null)}>
            <PlusIcon /> New category
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Value ×</TableHead>
              <TableHead className="text-right">Items</TableHead>
              <TableHead className="w-24">Enabled</TableHead>
              <TableHead className="w-24 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!categories || categories.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  {categories === null ? (loadError ?? "Loading…") : "No categories yet. Create the first one."}
                </TableCell>
              </TableRow>
            ) : (
              categories.map((category) => (
                <TableRow key={category.id} className={cn(!category.enabled && "text-muted-foreground")}>
                  <TableCell className="font-medium">
                    <span className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
                        <CategoryIcon
                          category={category}
                          className="size-full"
                          iconClassName="size-4 text-muted-foreground"
                        />
                      </span>
                      {category.name}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">×{category.valueMultiplierBp / 10_000}</TableCell>
                  <TableCell
                    className="text-right tabular-nums"
                    title={`${category.enabledItemCount} of ${category.itemCount} enabled`}
                  >
                    {category.enabledItemCount === category.itemCount
                      ? category.itemCount
                      : `${category.enabledItemCount} / ${category.itemCount}`}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={category.enabled}
                      disabled={toggling.has(category.id)}
                      onCheckedChange={(on) => setEnabled(category, on)}
                      aria-label={`${category.enabled ? "Disable" : "Enable"} ${category.name}`}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openForm(category)}
                      aria-label={`Edit ${category.name}`}
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleting(category)}
                      disabled={category.itemCount > 0}
                      title={category.itemCount > 0 ? "Move or delete its items first" : undefined}
                      aria-label={`Delete ${category.name}`}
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

      <CategoryFormDialog open={formOpen} category={editing} onOpenChange={setFormOpen} onSaved={() => load()} />

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{deleting?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the category. Categories that still have items cannot be deleted.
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
