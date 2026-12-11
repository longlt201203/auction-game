"use client";

// Sound effects for the game room: each new view from the server is compared with the previous one, and what
// changed plays a sound (src/lib/sound.ts). The first view (joining, a refresh, a reconnect) plays nothing.
// The box opening has its own sounds, in FinishedBox (useRevealSounds).
import { useEffect, useRef } from "react";
import { playSound } from "@/lib/sound";
import type { BoxReveal } from "@/components/boxes/use-box-reveal";
import type { PlacedItem } from "@/shared/boxes";
import type { GameView, StageView } from "@/shared/game";

/** Changes whenever a new phase, auction or auction half starts. */
function stageKey(view: GameView): string {
  const s = view.stage;
  if (s.type === "auction") return `${view.round}-auction-${s.lot.kind === "box" ? s.lot.part : "clue"}`;
  return `${view.round}-${s.type}`;
}

const bought = (offers: { bought: boolean }[]) => offers.filter((o) => o.bought).length;

/** Timed steps where the last seconds tick: the ones where players still have to act. */
function ticks(stage: StageView): boolean {
  return (
    stage.type === "personal_purchase" ||
    (stage.type === "auction" && (stage.step === "sealed" || stage.step === "live"))
  );
}

export function useGameSounds(view: GameView | null) {
  const previous = useRef<GameView | null>(null);

  useEffect(() => {
    const prev = previous.current;
    previous.current = view;
    if (!prev || !view || prev.code !== view.code) return;
    const me = view.you.id;
    const s = view.stage;
    const p = prev.stage;

    if (view.finalCall && !prev.finalCall) playSound("alarm");

    if (stageKey(view) !== stageKey(prev)) {
      switch (s.type) {
        case "personal_purchase":
        case "auction":
          playSound("phase");
          break;
        case "shared_reveal":
          playSound("reveal");
          break;
        case "finished":
          if (view.you.playing) playSound(s.winnerIds.includes(me) ? "fanfare" : "gameOver");
          break;
      }
      return;
    }

    if (s.type === "lobby" && p.type === "lobby" && view.players.length > prev.players.length) {
      playSound("join");
    } else if (s.type === "personal_purchase" && p.type === "personal_purchase") {
      if (bought(s.buffOffers) > bought(p.buffOffers)) playSound("buff");
      else if (bought(s.offers) > bought(p.offers)) playSound("coin");
    } else if (s.type === "auction" && p.type === "auction") {
      if (s.step !== p.step) {
        if (s.step === "reveal") playSound("cards");
        else if (s.step === "result") playSound(s.result?.winnerId === me ? "win" : "gavel");
      } else if (s.step === "live" && (s.price !== p.price || s.leaderId !== p.leaderId)) {
        if (s.leaderId === me) playSound("bidOwn");
        else if (p.leaderId === me) playSound("outbid");
        else playSound("bid");
      }
    }
  }, [view]);
}

/**
 * The last seconds of a step you still have to act in. Used by the countdown itself, so only it re-renders as
 * the seconds go by.
 */
export function useTickSounds(view: GameView | null, secondsLeft: number | null) {
  const stage = view?.stage;
  const playing = view?.you.playing ?? false;
  useEffect(() => {
    if (!stage || !playing || !ticks(stage) || secondsLeft === null || secondsLeft <= 0 || secondsLeft > 5) return;
    playSound(secondsLeft <= 2 ? "tickUrgent" : "tick");
    // Only a new second should tick, not a new view in the same second.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);
}

/**
 * The box opening: each item as it appears (by rarity), the build-up before a rare one, a whoosh when the rest
 * is skipped, and each buff as it changes the box.
 */
export function useRevealSounds(
  items: PlacedItem[],
  reveal: Pick<BoxReveal, "order" | "count" | "animated" | "charging" | "chargeMs">,
  /** The buff or collection bonus step being played on the grid (MysteryBoxGrid's buffEffect). */
  bonusEffect: { key: number; tone?: "buff" | "collection" } | null,
) {
  const shown = useRef(reveal.count);
  useEffect(() => {
    const before = shown.current;
    shown.current = reveal.count;
    if (reveal.count <= before) return;
    // Revealed one by one: the newest item's sound. Several at once means the reveal was skipped.
    if (reveal.count === before + 1 && reveal.animated === reveal.count) {
      playSound("item", { rarity: items[reveal.order[reveal.count - 1]].rarity });
    } else {
      playSound("whoosh");
    }
  }, [reveal.count, reveal.animated, reveal.order, items]);

  useEffect(() => {
    if (reveal.charging === null) return;
    return playSound("charge", { durationMs: reveal.chargeMs });
    // A new charge per item; its length is fixed when it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal.charging]);

  const bonusKey = bonusEffect?.key ?? null;
  const bonusTone = bonusEffect?.tone ?? "buff";
  useEffect(() => {
    if (bonusKey !== null) playSound(bonusTone === "collection" ? "coin" : "buffApply");
    // Once per step: the tone comes with the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bonusKey]);
}
