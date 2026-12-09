"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { ClueContent, CluePreview as CluePreviewData } from "@/shared/clues";
import { CLUE_ROUNDS, type CluePhase } from "@/shared/game-constants";

const PHASE_LABELS: Record<CluePhase, string> = {
  personal_purchase: "Personal purchase",
  shared_reveal: "Shared reveal",
  clue_auction: "Clue auction",
};

const numberFormat = new Intl.NumberFormat("en-US");

function ClueList({ clues, showPrice }: { clues: ClueContent[]; showPrice?: boolean }) {
  if (clues.length === 0) return <p className="text-sm text-destructive">No clue left to draw.</p>;
  return (
    <ul className="flex flex-col gap-1.5">
      {clues.map((clue) => (
        <li key={clue.definitionId} className="flex items-start gap-2 text-sm">
          <span className="min-w-0 flex-1">
            <span className="block text-muted-foreground">{clue.title.en}</span>
            <span className="block">{clue.text.en}</span>
          </span>
          {showPrice && (
            <span className="shrink-0 text-xs font-medium tabular-nums">{numberFormat.format(clue.price)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Clues for a previewed box: a sample draw for a whole game, or every clue in src/config/clues.json. */
export function CluePreview({ preview, className }: { preview: CluePreviewData; className?: string }) {
  const [view, setView] = useState<"draw" | "all">("draw");
  const applicable = preview.all.filter((c) => c.text !== null).length;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Clues</CardTitle>
        <CardDescription>
          {view === "draw"
            ? "A sample draw of this box's clues for a 4-player game. Each player gets their own personal purchase offers, shown with their prices."
            : `${applicable} of ${preview.all.length} clues apply to this box. Clues are defined in src/config/clues.json.`}
        </CardDescription>
        <CardAction className="flex gap-1">
          <Button size="sm" variant={view === "draw" ? "secondary" : "ghost"} onClick={() => setView("draw")}>
            Sample game
          </Button>
          <Button size="sm" variant={view === "all" ? "secondary" : "ghost"} onClick={() => setView("all")}>
            All clues
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {view === "draw" ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: CLUE_ROUNDS }, (_, i) => i + 1).map((round) => (
              <section key={round} className="flex flex-col gap-2 rounded-lg border p-3">
                <h3 className="text-sm font-semibold">Round {round}</h3>
                {preview.draw
                  .filter((s) => s.round === round)
                  .map((step) => (
                    <div key={step.phase} className="flex flex-col gap-1.5">
                      <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {PHASE_LABELS[step.phase]}
                      </h4>
                      {step.phase === "personal_purchase" ? (
                        <div className="flex flex-col gap-2">
                          {step.offers.map((offer) => (
                            <div key={offer.playerId} className="flex flex-col gap-1 border-l-2 pl-2">
                              <span className="text-xs font-medium">{offer.playerId}</span>
                              <ClueList clues={offer.clues} showPrice />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <ClueList clues={step.clues} />
                      )}
                    </div>
                  ))}
              </section>
            ))}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Clue</TableHead>
                <TableHead>Answer for this box</TableHead>
                <TableHead className="text-right">Price</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.all.map((clue) => (
                <TableRow key={clue.id}>
                  <TableCell className="align-top whitespace-normal">
                    <span className="block font-medium">{clue.title}</span>
                    <span className="block font-mono text-xs text-muted-foreground">
                      {clue.id} · {clue.kind}
                    </span>
                  </TableCell>
                  <TableCell className={cn("align-top whitespace-normal", clue.text === null && "text-muted-foreground italic")}>
                    {clue.text ?? "Doesn't apply to this box"}
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">{numberFormat.format(clue.price)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
