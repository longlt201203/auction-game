"use client";

// "Tranh đấu giá": calling the final auction. During the clue rounds (from FINAL_CALL_FIRST_ROUND) any player can
// skip the rest of them; the box auction then follows the phase in progress, and the caller pays a share of the
// box's value at the reveal. Once called, every player sees who called it until the box auction ends.
import { useState } from "react";
import { GavelIcon, ZapIcon } from "lucide-react";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import type { GameView } from "@/shared/game";
import {
  canCallFinal,
  FINAL_CALL_FIRST_ROUND,
  FINAL_CALL_PENALTY_BP,
  type CluePhase,
} from "@/shared/game-constants";
import type { GameActions } from "./game-room";

function cluePhaseOf(view: GameView): CluePhase | null {
  const s = view.stage;
  if (s.type === "personal_purchase" || s.type === "shared_reveal") return s.type;
  if (s.type === "auction" && s.lot.kind === "clue") return "clue_auction";
  return null;
}

export function FinalCallCard({ view, actions }: { view: GameView; actions: GameActions }) {
  const { t, n } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const phase = cluePhaseOf(view);
  const percentOf = (bp: number) => `${n(bp / 100)}%`;

  if (view.finalCall) {
    const inFinal = view.stage.type === "auction" && view.stage.lot.kind === "box";
    if (phase === null && !inFinal) return null;
    const you = view.finalCall.playerId === view.you.id;
    const params = {
      name: you ? t.common.you : (view.players.find((p) => p.id === view.finalCall!.playerId)?.name ?? t.common.unknownPlayer),
      you,
      round: view.finalCall.round,
      percent: percentOf(view.finalCall.penaltyBp),
    };
    return (
      <Card size="sm" className="border-amber-500/40 bg-amber-500/10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ZapIcon className="size-4 text-amber-400" aria-hidden /> {t.finalCall.calledTitle}
          </CardTitle>
          <CardDescription>{inFinal ? t.finalCall.calledInFinal(params) : t.finalCall.called(params)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (phase === null) return null;

  if (view.round < FINAL_CALL_FIRST_ROUND) {
    return <p className="px-1 text-sm text-muted-foreground">{t.finalCall.notYet(FINAL_CALL_FIRST_ROUND)}</p>;
  }

  const penaltyBp = FINAL_CALL_PENALTY_BP[view.round];
  if (penaltyBp === undefined || !canCallFinal(view.round, phase)) return null;
  const percent = percentOf(penaltyBp);

  return (
    <Card size="sm">
      <CardContent className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t.finalCall.description(percent)}</p>
        <Button variant="destructive" onClick={() => setConfirming(true)}>
          <GavelIcon /> {t.finalCall.button} ({percent})
        </Button>
      </CardContent>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.finalCall.confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>{t.finalCall.confirmBody(percent)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.finalCall.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                actions.callFinal();
              }}
            >
              {t.finalCall.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
