"use client";

// The room's side rail: buttons that open reference material (how to play, the item catalog, collections, values
// by rarity)
// in a dialog, so the play area keeps the box grid and the auction in view.
import type { ReactNode } from "react";
import { BookOpenIcon, GemIcon, LibraryBigIcon, LibraryIcon } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { GameView } from "@/shared/game";
import { CatalogCard } from "./catalog-card";
import { CollectionsCard } from "./collections-card";
import { RarityReferenceCard } from "./rarity-reference";
import { RulesCard } from "./rules-card";

export function RoomTools({ view, className }: { view: GameView; className?: string }) {
  const { t } = useI18n();
  const model = view.stage.type !== "lobby" ? view.valueModel : null;
  return (
    <nav aria-label={t.rules.title} className={cn("flex gap-2", className)}>
      <ToolButton icon={<BookOpenIcon />} label={t.room.tools.rules} title={t.rules.title}>
        <RulesCard collapsible={false} boxSize={view.valueModel?.boxSize ?? null} />
      </ToolButton>
      {model && (
        <ToolButton icon={<LibraryBigIcon />} label={t.room.tools.catalog} title={t.catalog.title}>
          <CatalogCard catalog={model.catalog} />
        </ToolButton>
      )}
      {model && model.collections.length > 0 && (
        <ToolButton icon={<LibraryIcon />} label={t.room.tools.collections} title={t.collections.title}>
          <CollectionsCard collections={model.collections} catalog={model.catalog} />
        </ToolButton>
      )}
      {model && (
        <ToolButton icon={<GemIcon />} label={t.room.tools.values} title={t.rarityReference.title}>
          <RarityReferenceCard valueRanges={model.valueRanges} />
        </ToolButton>
      )}
    </nav>
  );
}

/** A labelled icon button; `children` (a card) is shown in a dialog. */
function ToolButton({ icon, label, title, children }: { icon: ReactNode; label: string; title: string; children: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger
        title={title}
        className="flex w-16 flex-col items-center gap-1 rounded-xl border bg-card/80 px-1 py-2 text-[11px] leading-tight font-medium text-muted-foreground shadow-sm transition-colors hover:border-primary/50 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-popup-open:border-primary data-popup-open:text-primary [&_svg]:size-5"
      >
        {icon}
        <span className="text-center">{label}</span>
      </DialogTrigger>
      {/* The card is the visible surface; the dialog only positions it. */}
      <DialogContent className="max-h-[85dvh] overflow-y-auto bg-transparent p-0 ring-0 sm:max-w-lg">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
