"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageUrlField } from "@/components/images/image-url-field";
import { CollectionCover } from "@/components/items/item-image";
import { ApiRequestError, collectionsApi } from "@/lib/api";
import { collectionInputSchema, type ItemCollection } from "@/shared/collections";
import {
  DEFAULT_COLLECTION_BONUS_PER_ITEM_BP,
  DEFAULT_COLLECTION_MIN_ITEMS,
} from "@/shared/game-constants";

/** bonus: a percentage as typed, e.g. "1.5" (stored as basis points). minItems: as typed. */
type FormState = { name: string; description: string; imageUrl: string; bonus: string; minItems: string };
type FieldErrors = Partial<Record<keyof FormState, string>>;

/** API field name → form field. */
const FIELD_OF: Record<string, keyof FormState> = { bonusPerItemBp: "bonus" };

export function CollectionFormDialog({
  open,
  collection,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  /** Collection being edited, or null to create a new one. */
  collection: ItemCollection | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (collection: ItemCollection, created: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        {open && (
          <CollectionForm
            key={collection?.id ?? "new"}
            collection={collection}
            onSaved={(saved) => {
              onSaved(saved, collection === null);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CollectionForm({
  collection,
  onSaved,
}: {
  collection: ItemCollection | null;
  onSaved: (collection: ItemCollection) => void;
}) {
  const [form, setForm] = useState<FormState>({
    name: collection?.name ?? "",
    description: collection?.description ?? "",
    imageUrl: collection?.imageUrl ?? "",
    bonus: String((collection?.bonusPerItemBp ?? DEFAULT_COLLECTION_BONUS_PER_ITEM_BP) / 100),
    minItems: String(collection?.minItems ?? DEFAULT_COLLECTION_MIN_ITEMS),
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const bonus = Number(form.bonus.trim());
    const parsed = collectionInputSchema.safeParse({
      name: form.name,
      description: form.description,
      imageUrl: form.imageUrl.trim() || null,
      bonusPerItemBp: form.bonus.trim() && Number.isFinite(bonus) ? Math.round(bonus * 100) : NaN,
      minItems: form.minItems.trim() ? Number(form.minItems.trim()) : NaN,
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        next[FIELD_OF[key] ?? (key as keyof FormState)] ??= issue.message;
      }
      setErrors(next);
      return;
    }

    setSubmitting(true);
    try {
      const saved = collection
        ? await collectionsApi.update(collection.id, parsed.data)
        : await collectionsApi.create(parsed.data);
      toast.success(collection ? `Updated "${saved.name}"` : `Created "${saved.name}"`);
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.fields) {
          const next: FieldErrors = {};
          for (const [key, message] of Object.entries(err.fields)) next[FIELD_OF[key] ?? (key as keyof FormState)] = message;
          setErrors(next);
        }
        else if (err.status === 409) setErrors({ name: err.message });
      }
      toast.error(err instanceof Error ? err.message : "Could not save the collection");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{collection ? "Edit collection" : "New collection"}</DialogTitle>
        <DialogDescription>
          A collection groups catalog items. An item can be in any number of collections, whatever its category.
          {!collection && " Add items after creating it."}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <Label htmlFor="collection-name">Name</Label>
        <Input
          id="collection-name"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          aria-invalid={!!errors.name}
          autoFocus
        />
        {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
      </div>

      <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <Label htmlFor="collection-bonus">Bonus per item (%)</Label>
          <Input
            id="collection-bonus"
            inputMode="decimal"
            value={form.bonus}
            onChange={(e) => set("bonus", e.target.value)}
            aria-invalid={!!errors.bonus}
            className="w-32"
          />
          {errors.bonus && <p className="text-xs text-destructive">{errors.bonus}</p>}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="collection-min-items">Minimum different items</Label>
          <Input
            id="collection-min-items"
            inputMode="numeric"
            value={form.minItems}
            onChange={(e) => set("minItems", e.target.value)}
            aria-invalid={!!errors.minItems}
            className="w-32"
          />
          {errors.minItems && <p className="text-xs text-destructive">{errors.minItems}</p>}
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="collection-description">Description</Label>
        <textarea
          id="collection-description"
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          aria-invalid={!!errors.description}
          rows={3}
          placeholder="Optional"
          className="min-h-16 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30"
        />
        {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
      </div>

      <ImageUrlField
        id="collection-image-url"
        label="Cover"
        value={form.imageUrl}
        onChange={(url) => set("imageUrl", url)}
        error={errors.imageUrl}
        hint="Without a cover, a generic icon is shown."
        renderPreview={(url) => (
          <CollectionCover
            collection={{ name: form.name || "Collection cover", imageUrl: url || null }}
            className="size-full p-1"
            iconClassName="size-8 p-0 text-muted-foreground"
          />
        )}
      />

      <DialogFooter showCloseButton>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : collection ? "Save changes" : "Create collection"}
        </Button>
      </DialogFooter>
    </form>
  );
}
