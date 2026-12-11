"use client";

// "How to play": a collapsible rules explanation, worded in the player's language from the rule constants,
// so it stays true when they change.
import { useState } from "react";
import { BookOpenIcon, ChevronDownIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { BoxSize } from "@/shared/box-size";
import {
  LIVE_BID_LIMIT,
  BOX_LOSS_SHARE_BP,
  INVESTMENT_FUND_PAYOUT_BP,
  BOX_FEE_BP,
  GAME_STAKE_CAP,
  CLUE_DRAW_COUNTS,
  CLUE_ROUNDS,
  FINAL_CALL_FIRST_ROUND,
  FINAL_CALL_PENALTY_BP,
  GAME_TIMINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_RAISE,
  PERSONAL_PURCHASE_LIMIT,
  BUFF_OFFER_COUNT,
  STARTING_BALANCE,
} from "@/shared/game-constants";

/** `boxSize`: the game's grid size; outside a game (home screen) the rules don't name one, since admins can change it. */
export function RulesCard({
  defaultOpen = false,
  collapsible = true,
  className,
  boxSize = null,
}: {
  defaultOpen?: boolean;
  /** false: always open, with a plain title (e.g. inside a dialog). */
  collapsible?: boolean;
  className?: string;
  boxSize?: BoxSize | null;
}) {
  const [toggled, setOpen] = useState(defaultOpen);
  const open = !collapsible || toggled;
  const { t, n } = useI18n();
  const sec = (ms: number) => Math.round(ms / 1000);
  const sections = t.rules.sections({
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    start: n(STARTING_BALANCE),
    rounds: CLUE_ROUNDS,
    offers: CLUE_DRAW_COUNTS.personal_purchase,
    buffOffers: BUFF_OFFER_COUNT,
    purchaseLimit: PERSONAL_PURCHASE_LIMIT,
    boxSize,
    minRaiseClue: n(MIN_RAISE.clue),
    minRaiseBox: n(MIN_RAISE.box),
    boxBidLimit: LIVE_BID_LIMIT.box,
    clueBidLimit: LIVE_BID_LIMIT.clue,
    lossShare: `${BOX_LOSS_SHARE_BP / 100}%`,
    fundShare: `${INVESTMENT_FUND_PAYOUT_BP / 100}%`,
    stakeCap: n(GAME_STAKE_CAP),
    boxFeeWhole: `${n(BOX_FEE_BP.whole / 100)}%`,
    boxFeeHalf: `${n(BOX_FEE_BP.top / 100)}%`,
    purchaseSec: sec(GAME_TIMINGS.personalPurchaseMs),
    clueSealedSec: sec(GAME_TIMINGS.clueSealedBidMs),
    boxSealedSec: sec(GAME_TIMINGS.boxSealedBidMs),
    clueLiveSec: sec(GAME_TIMINGS.clueLiveCountdownMs),
    boxLiveSec: sec(GAME_TIMINGS.boxLiveCountdownMs),
    finalCallFirstRound: FINAL_CALL_FIRST_ROUND,
    finalCallPenalties: Object.entries(FINAL_CALL_PENALTY_BP).map(([round, bp]) => ({
      round: Number(round),
      percent: `${n(bp! / 100)}%`,
    })),
  });

  return (
    <Card size="sm" className={className}>
      <CardHeader>
        <CardTitle>
          {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            title={open ? t.rules.hide : t.rules.show}
            className="flex w-full items-center gap-2 text-left"
          >
            <BookOpenIcon className="size-4" aria-hidden />
            <span className="flex-1">{t.rules.title}</span>
            <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
          ) : (
            <span className="flex items-center gap-2">
              <BookOpenIcon className="size-4" aria-hidden />
              {t.rules.title}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      {open && (
        <CardContent className="flex flex-col gap-3 text-sm">
          {sections.map((section) => (
            <section key={section.title}>
              <h3 className="mb-1 font-medium">{section.title}</h3>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {section.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          ))}
        </CardContent>
      )}
    </Card>
  );
}
