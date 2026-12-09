"use client";

// Admin form for the box grid size (GET/PUT /api/box-size). New games use it; running games keep their box.
import { useEffect, useState, type FormEvent } from "react";
import { RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiRequestError, boxSizeApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { BoxSize } from "@/shared/box-size";
import { DEFAULT_BOX_SIZE, MAX_BOX_SIDE, MIN_BOX_SIDE } from "@/shared/game-constants";

type Inputs = { width: string; height: string };

const toInputs = (size: BoxSize): Inputs => ({ width: String(size.width), height: String(size.height) });

/** A whole number in [MIN_BOX_SIDE, MAX_BOX_SIDE], or null. */
function parseSide(input: string): number | null {
  if (!/^\d+$/.test(input.trim())) return null;
  const n = Number(input);
  return n >= MIN_BOX_SIDE && n <= MAX_BOX_SIDE ? n : null;
}

export function BoxSizeForm() {
  const [saved, setSaved] = useState<BoxSize | null>(null);
  const [inputs, setInputs] = useState<Inputs | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    boxSizeApi.get().then(
      (size) => {
        if (cancelled) return;
        setSaved(size);
        setInputs(toInputs(size));
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load the box size");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (!inputs || !saved) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Box size</CardTitle>
          <CardDescription className={cn(loadError && "text-destructive")}>{loadError ?? "Loading…"}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const width = parseSide(inputs.width);
  const height = parseSide(inputs.height);
  const valid = width !== null && height !== null;
  const dirty = width !== saved.width || height !== saved.height;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (width === null || height === null) return;
    setSaving(true);
    try {
      const next = await boxSizeApi.save({ width, height });
      setSaved(next);
      setInputs(toInputs(next));
      toast.success("Box size saved");
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not save the box size");
    } finally {
      setSaving(false);
    }
  }

  const field = (key: keyof Inputs, label: string, value: number | null) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`box-${key}`}>{label}</Label>
      <Input
        id={`box-${key}`}
        inputMode="numeric"
        value={inputs[key]}
        onChange={(e) => setInputs({ ...inputs, [key]: e.target.value })}
        aria-invalid={value === null}
        className="tabular-nums"
      />
    </div>
  );

  return (
    <Card>
      <form onSubmit={onSubmit} className="contents">
        <CardHeader>
          <CardTitle>Box size</CardTitle>
          <CardDescription>
            The mystery box grid, in cells. New games use it; games already running keep their box.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-4">
            {field("width", "Width", width)}
            {field("height", "Height", height)}
          </div>
          {valid ? (
            <p className="text-sm text-muted-foreground">
              {width * height} cells. Box generation fills a share of them, so a bigger box holds more items and is
              worth more.
            </p>
          ) : (
            <p className="text-sm text-destructive">
              Each side must be a whole number from {MIN_BOX_SIDE} to {MAX_BOX_SIDE}.
            </p>
          )}
        </CardContent>
        <CardFooter className="gap-2">
          <Button type="submit" disabled={saving || !valid || !dirty}>
            {saving ? "Saving…" : "Save size"}
          </Button>
          <Button type="button" variant="outline" disabled={!dirty || saving} onClick={() => setInputs(toInputs(saved))}>
            Discard changes
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="ml-auto"
            disabled={saving}
            onClick={() => setInputs(toInputs(DEFAULT_BOX_SIZE))}
          >
            <RotateCcwIcon /> Use default ({DEFAULT_BOX_SIZE.width}×{DEFAULT_BOX_SIZE.height})
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
