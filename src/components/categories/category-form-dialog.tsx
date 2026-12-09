"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImageUrlField } from "@/components/images/image-url-field";
import { CategoryIcon } from "@/components/items/item-image";
import { ApiRequestError, categoriesApi } from "@/lib/api";
import { categoryInputSchema, type ItemCategory } from "@/shared/categories";

type FormState = { name: string; iconUrl: string };
type FieldErrors = Partial<Record<keyof FormState, string>>;

export function CategoryFormDialog({
  open,
  category,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  /** Category being edited, or null to create a new one. */
  category: ItemCategory | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (category: ItemCategory) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        {open && (
          <CategoryForm
            key={category?.id ?? "new"}
            category={category}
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

function CategoryForm({
  category,
  onSaved,
}: {
  category: ItemCategory | null;
  onSaved: (category: ItemCategory) => void;
}) {
  const [form, setForm] = useState<FormState>({ name: category?.name ?? "", iconUrl: category?.iconUrl ?? "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = categoryInputSchema.safeParse({ name: form.name, iconUrl: form.iconUrl.trim() || null });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as keyof FormState] ??= issue.message;
      setErrors(next);
      return;
    }

    setSubmitting(true);
    try {
      const saved = category
        ? await categoriesApi.update(category.id, parsed.data)
        : await categoriesApi.create(parsed.data);
      toast.success(category ? `Updated "${saved.name}"` : `Created "${saved.name}"`);
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.fields) setErrors(err.fields as FieldErrors);
        else if (err.status === 409) setErrors({ name: err.message });
      }
      toast.error(err instanceof Error ? err.message : "Could not save the category");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{category ? "Edit category" : "New category"}</DialogTitle>
        <DialogDescription>
          The icon is also shown for items in this category that have no picture of their own.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <Label htmlFor="category-name">Name</Label>
        <Input
          id="category-name"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          aria-invalid={!!errors.name}
          autoFocus
        />
        {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
      </div>

      <ImageUrlField
        id="category-icon-url"
        label="Icon"
        value={form.iconUrl}
        onChange={(url) => set("iconUrl", url)}
        error={errors.iconUrl}
        hint="Without an icon, a generic tag icon is shown."
        renderPreview={(url) => (
          <CategoryIcon
            category={{ name: form.name || "Category icon", iconUrl: url || null }}
            className="size-full p-1"
            iconClassName="size-8 p-0 text-muted-foreground"
          />
        )}
      />

      <DialogFooter showCloseButton>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : category ? "Save changes" : "Create category"}
        </Button>
      </DialogFooter>
    </form>
  );
}
