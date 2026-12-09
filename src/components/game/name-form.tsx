"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n";

export const MAX_NAME_LENGTH = 24;

/** Asks for the player's display name. */
export function NameForm({
  initial = "",
  submitLabel,
  onSubmit,
}: {
  initial?: string;
  submitLabel: string;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState(initial);
  const { t } = useI18n();
  const trimmed = name.trim();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (trimmed) onSubmit(trimmed);
  }

  return (
    <form onSubmit={submit} className="grid gap-2">
      <Label htmlFor="player-name">{t.home.yourName}</Label>
      <div className="flex gap-2">
        <Input
          id="player-name"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.home.namePlaceholder}
          autoFocus
        />
        <Button type="submit" disabled={!trimmed}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
