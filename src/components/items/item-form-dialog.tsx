"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ImageUrlField } from "@/components/images/image-url-field";
import { CategoryIcon, ItemImage } from "@/components/items/item-image";
import { RARITY_BADGE_STYLES } from "@/components/items/item-visuals";
import { ApiRequestError, itemsApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ItemCategory } from "@/shared/categories";
import { ITEM_RARITIES, type ItemRarity } from "@/shared/game-constants";
import { itemInputSchema, sortRarities, type ItemDefinition } from "@/shared/items";

type FormState = {
  name: string;
  categoryId: string | null;
  /** Uploaded image path or external URL; "" = no image. */
  imageUrl: string;
  rarities: ItemRarity[];
  /** As typed; "" = no fixed price. */
  fixedPrice: string;
};
type FieldErrors = Partial<Record<keyof FormState, string>>;

const EMPTY: FormState = { name: "", categoryId: null, imageUrl: "", rarities: [...ITEM_RARITIES], fixedPrice: "" };

function toFormState(item: ItemDefinition | null): FormState {
  if (!item) return EMPTY;
  return {
    name: item.name,
    categoryId: item.categoryId,
    imageUrl: item.imageUrl ?? "",
    rarities: item.rarities,
    fixedPrice: item.fixedPrice === null ? "" : String(item.fixedPrice),
  };
}

/** "" → null; digits with optional thousands separators → the number; anything else → NaN (a form error). */
function parsePrice(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/[\s,.]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
}

export function ItemFormDialog({
  open,
  item,
  categories,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  /** Item being edited, or null to create a new one. */
  item: ItemDefinition | null;
  /** Categories to pick from. */
  categories: ItemCategory[];
  onOpenChange: (open: boolean) => void;
  /** Called with the created/updated item after a successful save. */
  onSaved: (item: ItemDefinition) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        {/* Keyed so the form state resets each time the dialog opens for a different item. */}
        {open && (
          <ItemForm
            key={item?.id ?? "new"}
            item={item}
            categories={categories}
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

function ItemForm({
  item,
  categories,
  onSaved,
}: {
  item: ItemDefinition | null;
  categories: ItemCategory[];
  onSaved: (item: ItemDefinition) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toFormState(item));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const categoryItems = categories.map((c) => ({ value: c.id, label: c.name }));
  const category = categories.find((c) => c.id === form.categoryId) ?? null;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = itemInputSchema.safeParse({
      ...form,
      imageUrl: form.imageUrl.trim() || null,
      fixedPrice: parsePrice(form.fixedPrice),
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FormState;
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }

    setSubmitting(true);
    try {
      const saved = item ? await itemsApi.update(item.id, parsed.data) : await itemsApi.create(parsed.data);
      toast.success(item ? `Updated "${saved.name}"` : `Created "${saved.name}"`);
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setErrors(err.fields as FieldErrors);
      toast.error(err instanceof Error ? err.message : "Could not save the item");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{item ? "Edit item" : "New item"}</DialogTitle>
        <DialogDescription>
          Rarity, size and value are generated each time the item is placed in a mystery box: the rarity among the
          ones allowed below, and the value from the rarity&apos;s range times the category multiplier, unless the item
          has a fixed price.
        </DialogDescription>
      </DialogHeader>

      <Field label="Name" htmlFor="item-name" error={errors.name}>
        <Input
          id="item-name"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          aria-invalid={!!errors.name}
          autoFocus
        />
      </Field>

      <Field label="Category" error={errors.categoryId}>
        <Select items={categoryItems} value={form.categoryId} onValueChange={(v) => set("categoryId", v)}>
          <SelectTrigger className="w-full" aria-invalid={!!errors.categoryId}>
            <SelectValue placeholder={categories.length ? "Select category" : "No categories yet"} />
          </SelectTrigger>
          <SelectContent>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                <CategoryIcon category={c} iconClassName="text-muted-foreground" />
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <ImageUrlField
        id="item-image-url"
        label="Image"
        value={form.imageUrl}
        onChange={(url) => set("imageUrl", url)}
        error={errors.imageUrl}
        hint="Without an image, the category icon is shown."
        renderPreview={(url) => (
          <ItemImage
            imageUrl={url || null}
            category={category}
            name={form.name || "Item image"}
            className="size-full p-1"
            iconClassName="size-8 p-0 text-muted-foreground"
          />
        )}
      />

      <Field label="Rarities" error={errors.rarities}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Allowed rarities">
          {ITEM_RARITIES.map((rarity) => {
            const on = form.rarities.includes(rarity);
            return (
              <button
                key={rarity}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set("rarities", on ? form.rarities.filter((r) => r !== rarity) : sortRarities([...form.rarities, rarity]))
                }
                className={cn(
                  "h-8 w-10 rounded-md border text-sm font-semibold transition-colors",
                  on ? cn(RARITY_BADGE_STYLES[rarity], "border-transparent") : "border-dashed text-muted-foreground hover:bg-muted/50",
                )}
              >
                {rarity}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          A placement of this item only gets one of these. A rarity no enabled item allows is never drawn.
        </p>
      </Field>

      <Field label="Fixed price" htmlFor="item-fixed-price" error={errors.fixedPrice}>
        <Input
          id="item-fixed-price"
          inputMode="numeric"
          placeholder="None: drawn from the rarity's value range"
          value={form.fixedPrice}
          onChange={(e) => set("fixedPrice", e.target.value)}
          aria-invalid={!!errors.fixedPrice}
        />
        <p className="text-xs text-muted-foreground">
          Every placement is worth exactly this, whatever its rarity, and the category multiplier doesn&apos;t apply.
          Players see it in the catalog.
        </p>
      </Field>

      <DialogFooter showCloseButton>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : item ? "Save changes" : "Create item"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
