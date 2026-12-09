"use client";

import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Loader2Icon, UploadIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadsApi } from "@/lib/api";
import { IMAGE_ACCEPT, MAX_IMAGE_BYTES } from "@/shared/uploads";

/**
 * Image picker for forms: upload a file (stored immediately via POST /api/uploads, saved with the form)
 * or paste an image URL. The value is the URL string; "" = no image.
 */
export function ImageUrlField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  renderPreview,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (url: string) => void;
  error?: string;
  /** Shown under the input when there is no error, after the accepted formats. */
  hint?: string;
  /** Renders the preview for the trimmed URL ("" = none), so callers choose the fallback icon. */
  renderPreview: (url: string) => ReactNode;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const url = value.trim();

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(`Image is too large (max ${MAX_IMAGE_BYTES / 1024 / 1024} MB)`);
      return;
    }
    setUploading(true);
    try {
      const { url: uploaded } = await uploadsApi.uploadImage(file);
      onChange(uploaded);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-start gap-3">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
          {uploading ? (
            <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-label="Uploading" />
          ) : (
            renderPreview(url)
          )}
        </div>
        <div className="grid min-w-0 flex-1 gap-2">
          <div className="flex gap-2">
            <input ref={fileInput} type="file" accept={IMAGE_ACCEPT} onChange={onFile} hidden />
            <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileInput.current?.click()}>
              <UploadIcon /> {uploading ? "Uploading…" : "Upload"}
            </Button>
            {url && (
              <Button type="button" variant="ghost" size="sm" disabled={uploading} onClick={() => onChange("")}>
                <XIcon /> Remove
              </Button>
            )}
          </div>
          <Input
            id={id}
            type="url"
            placeholder="…or paste an image URL (https://…)"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={!!error}
            disabled={uploading}
          />
          {error ? (
            <p className="text-xs text-destructive">{error}</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              PNG, JPEG, WebP, GIF or AVIF, up to {MAX_IMAGE_BYTES / 1024 / 1024} MB.{hint && ` ${hint}`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
