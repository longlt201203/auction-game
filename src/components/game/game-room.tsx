"use client";

import { useEffect, useMemo, useState, type Ref } from "react";
import Link from "next/link";
import { CheckIcon, CrownIcon, LogOutIcon, SparklesIcon, TimerIcon, WifiOffIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSocket } from "@/hooks/use-socket";
import { usePlayerIdentity } from "@/lib/player-identity";
import { LanguageSwitcher, useI18n, type I18n } from "@/i18n";
import { ThemePicker } from "@/components/theme/theme-picker";
import { SoundToggle } from "@/components/sound/sound-toggle";
import { ACK_TIMEOUT_MS, type GameClientSocket } from "@/lib/socket";
import { cn } from "@/lib/utils";
import { alarm, pop, useAnimateOnChange } from "@/lib/motion";
import { AnimatedNumber, MotionIn } from "@/components/motion";
import type { GameView } from "@/shared/game";
import { CLUE_ROUNDS, GAME_STAKE_CAP } from "@/shared/game-constants";
import type { Ack, AckFailure } from "@/shared/socket-events";
import { stageLabel } from "./format";
import { Money } from "./money";
import { useBoxEstimate } from "./value-estimate";
import { NameForm } from "./name-form";
import { BoxIntelCard, type ClueFocus } from "./box-intel";
import { RoomTools } from "./room-tools";
import { FinishedBox, StagePanel } from "./stage-panels";
import { FinalCallCard } from "./final-call";
import { useGameSounds, useTickSounds } from "./use-game-sounds";
import type { BoxSplitView } from "@/components/boxes/split-overlay";
import type { Messages } from "@/i18n/messages/en";

/** Player actions; failures are shown as toasts. */
export type GameActions = ReturnType<typeof makeActions>;

function makeActions(socket: GameClientSocket, i18n: I18n) {
  /** Ack handler with a timeout: errors and missing responses become toasts in the player's language. */
  const onAck = (err: Error | null, res: Parameters<Ack<null>>[0]) => {
    if (err) toast.error(i18n.t.common.noResponse);
    else if (!res.ok) toast.error(i18n.error(res));
  };
  const s = () => socket.timeout(ACK_TIMEOUT_MS);
  return {
    start: () => s().emit("game:start", onAck),
    setReady: (ready: boolean) => s().emit("game:ready", { ready }, onAck),
    buyClue: (clueId: string) => s().emit("game:buy-clue", { clueId }, onAck),
    buyBuff: (buffId: string) => s().emit("game:buy-buff", { buffId }, onAck),
    done: () => s().emit("game:done", onAck),
    callFinal: () => s().emit("game:call-final", onAck),
    sealedBid: (amount: number) => s().emit("auction:sealed-bid", { amount }, onAck),
    raise: (amount: number) => s().emit("auction:raise", { amount }, onAck),
    pass: () => s().emit("auction:pass", onAck),
  };
}

/**
 * Seconds left until `endsAt`, or null when there is no timer. It checks 4 times a second but only re-renders
 * when the shown second changes.
 */
function useSecondsLeft(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const left = (at: number) => Math.ceil((endsAt - at) / 1000);
    const id = setInterval(() => {
      const at = Date.now();
      setNow((prev) => (left(prev) === left(at) ? prev : at));
    }, 250);
    return () => clearInterval(id);
  }, [endsAt]);
  return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/**
 * The phase countdown, with its alarm and tick sounds in the last seconds. Its own component, so the seconds
 * going by re-render only this, not the whole room.
 */
function Countdown({ view, endsAt }: { view: GameView; endsAt: number | null }) {
  const secondsLeft = useSecondsLeft(endsAt);
  useTickSounds(view, secondsLeft);
  // The last seconds tick with a pulse and a shake.
  const timerRef = useAnimateOnChange<HTMLDivElement>(
    secondsLeft,
    (el) => alarm(el),
    secondsLeft !== null && secondsLeft > 0 && secondsLeft <= 5,
  );
  if (secondsLeft === null) return null;
  return (
    <div
      ref={timerRef}
      className={cn("flex items-center gap-1.5 text-3xl font-bold tabular-nums", secondsLeft <= 5 && "text-destructive")}
    >
      <TimerIcon className="size-6" aria-hidden />
      {secondsLeft}s
    </div>
  );
}

export function GameRoom({ code }: { code: string }) {
  const { identity, setName } = usePlayerIdentity();
  const { t } = useI18n();

  if (identity === undefined) return <p className="text-muted-foreground">{t.common.loading}</p>;
  if (identity === null) {
    return (
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <CardTitle>{t.room.joinTitle(code.toUpperCase())}</CardTitle>
            <div className="flex items-center gap-1.5">
              <SoundToggle />
              <ThemePicker />
              <LanguageSwitcher />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <NameForm submitLabel={t.home.join} onSubmit={setName} />
        </CardContent>
      </Card>
    );
  }
  return <ConnectedRoom code={code} playerId={identity.playerId} name={identity.name} />;
}

function ConnectedRoom({ code, playerId, name }: { code: string; playerId: string; name: string }) {
  const { socket, connected } = useSocket();
  const [state, setState] = useState<{ view: GameView; endsAt: number | null } | null>(null);
  const i18n = useI18n();
  const { t } = i18n;
  // The join error is kept as a failure (or "no response") and worded at render time, so it follows the language.
  const [joinError, setJoinError] = useState<AckFailure | "no_response" | null>(null);
  const actions = useMemo(() => makeActions(socket, i18n), [socket, i18n]);
  const [focusedClueId, setFocusedClueId] = useState<string | null>(null);
  const focus: ClueFocus = { focusedClueId, onFocusClue: setFocusedClueId };

  // Join on connect, and again after every reconnect (the server keeps the seat by player id).
  useEffect(() => {
    if (!connected) return;
    const apply = (view: GameView) =>
      setState({ view, endsAt: view.remainingMs === null ? null : Date.now() + view.remainingMs });
    socket.on("game:state", apply);
    socket.timeout(ACK_TIMEOUT_MS).emit("room:join", { code, playerId, name }, (err, res) => {
      if (err) {
        setJoinError("no_response");
      } else if (res.ok) {
        apply(res.data);
        setJoinError(null);
      } else {
        setJoinError(res);
      }
    });
    return () => {
      socket.off("game:state", apply);
    };
  }, [socket, connected, code, playerId, name]);

  useGameSounds(state?.view ?? null);
  const estimate = useBoxEstimate(state?.view ?? null);
  const balanceRef = useAnimateOnChange<HTMLDivElement>(state?.view.you.balance, (el) => pop(el, 1.2));

  if (joinError) {
    return (
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t.room.cantJoin(code.toUpperCase())}</CardTitle>
          <CardDescription className="text-destructive">
            {joinError === "no_response" ? t.common.noResponse : i18n.error(joinError)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/" className={buttonVariants()}>
            {t.common.backToStart}
          </Link>
        </CardContent>
      </Card>
    );
  }
  if (!state) return <p className="text-muted-foreground">{connected ? t.room.joining : t.room.connecting}</p>;

  const { view } = state;
  const finished = view.stage.type === "finished";
  // The box view is for deciding bids; once the game ends the real box is shown instead.
  // Players sitting the game out have nothing to bid with, so they only see the phase.
  const showIntel = view.you.playing && ["personal_purchase", "shared_reveal", "auction"].includes(view.stage.type);

  return (
    // Large screens: tool rail | box grid | player info, round and timer, the phase's panel (the right column
    // stays in view while the page scrolls). Smaller screens stack them: tools, round and timer (sticky),
    // the phase's panel, the grid, then player info.
    <div className="flex w-full max-w-[100rem] flex-col gap-4 lg:grid lg:grid-cols-[auto_minmax(0,1fr)_minmax(20rem,26rem)] lg:items-start">
      <RoomTools view={view} className="order-0 flex-row lg:sticky lg:top-4 lg:flex-col" />

      <div className="order-3 flex min-w-0 flex-col gap-4 lg:order-none">
        {showIntel ? (
          <BoxIntelCard
            clues={view.knownClues}
            focus={focus}
            estimate={estimate}
            valueModel={view.valueModel}
            split={auctionSplit(view, t)}
          />
        ) : finished ? (
          // Results: the opened box takes the grid's place; standings go in the side column.
          <FinishedBox view={view} />
        ) : (
          // Lobby and sitting out: the phase's panel takes the centre.
          <StagePanel view={view} actions={actions} />
        )}
      </div>

      {/* "contents" on small screens, so its cards are ordered with the rest of the page. On large screens the
          cards keep their height (shrink-0) and the column scrolls: a shrunk card would clip its content. */}
      <aside className="contents lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100dvh-2rem)] lg:flex-col lg:gap-4 lg:overflow-y-auto lg:pb-1 lg:*:shrink-0">
        <PlayerInfoCard view={view} balanceRef={balanceRef} className="order-4 lg:order-none" />
        <RoundCard
          view={view}
          endsAt={state.endsAt}
          connected={connected}
          onLeave={() => socket.emit("room:leave")}
          className="sticky top-2 z-40 order-1 lg:static lg:order-none"
        />
        {(showIntel || finished) && (
          <div className="order-2 flex flex-col gap-4 lg:order-none">
            <StagePanel view={view} actions={actions} />
            {view.you.playing && <FinalCallCard view={view} actions={actions} />}
          </div>
        )}
        {!showIntel && view.you.playing && view.stage.type !== "lobby" && view.stage.type !== "finished" && (
          <FinalCallCard view={view} actions={actions} />
        )}
      </aside>
    </div>
  );
}

/** The box being sold in halves (section 7.9): the cut, the half on sale, and who bought the earlier half. */
function auctionSplit(view: GameView, t: Messages): BoxSplitView | undefined {
  const { stage } = view;
  if (stage.type !== "auction" || stage.lot.kind !== "box" || stage.lot.parts.length < 2) return undefined;
  const { lot } = stage;
  const labels: BoxSplitView["labels"] = { [lot.part]: t.results.partName(lot.part) };
  for (const sale of lot.earlier) {
    const name = sale.winnerId ? view.players.find((p) => p.id === sale.winnerId)?.name : null;
    labels[sale.part] = `${t.results.partName(sale.part)} · ${name ?? "—"}`;
  }
  return { parts: lot.parts, active: lot.part, labels };
}

/** Room code, round, phase and the countdown, plus language and leave. */
function RoundCard({
  view,
  endsAt,
  connected,
  onLeave,
  className,
}: {
  view: GameView;
  endsAt: number | null;
  connected: boolean;
  onLeave: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  const inGame = view.stage.type !== "lobby";
  const label = stageLabel(view.stage, t);
  return (
    // Above the grid's rarity effects (z-30) when it sticks on small screens.
    <Card size="sm" className={cn("bg-card/95 shadow-lg shadow-black/30", className)}>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <div className="mr-auto">
            <div className="text-xs text-muted-foreground">{t.room.game}</div>
            <div className="font-mono text-lg font-semibold tracking-widest">{view.code}</div>
          </div>
          {!connected && (
            <Badge variant="destructive">
              <WifiOffIcon /> {t.room.reconnecting}
            </Badge>
          )}
          <SoundToggle />
          <ThemePicker />
          <LanguageSwitcher />
          {/* Leaving is explicit (not an unmount effect, which Strict Mode would fire on mount in dev). */}
          <Link href="/" onClick={onLeave} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <LogOutIcon /> {t.room.leave}
          </Link>
        </div>
        <div className="flex items-end gap-4">
          {inGame && view.round > 0 && view.stage.type !== "finished" && (
            <div>
              <div className="text-xs text-muted-foreground">{t.room.round}</div>
              <div className="text-lg font-semibold tabular-nums">
                {view.stage.type === "auction" && view.stage.lot.kind === "box" ? t.room.final : `${view.round} / ${CLUE_ROUNDS}`}
              </div>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted-foreground">{t.room.phase}</div>
            {/* Keyed by the label so each new phase slides in. */}
            <MotionIn key={label} variant="slide" className="truncate text-lg font-semibold">
              {label}
            </MotionIn>
          </div>
          <Countdown view={view} endsAt={endsAt} />
        </div>
      </CardContent>
    </Card>
  );
}

/** Your money, then everyone in the room. */
function PlayerInfoCard({
  view,
  balanceRef,
  className,
}: {
  view: GameView;
  balanceRef: Ref<HTMLDivElement>;
  className?: string;
}) {
  const { t, n, text } = useI18n();
  const leaderId = view.stage.type === "auction" ? view.stage.leaderId : null;
  const inGame = ["personal_purchase", "shared_reveal", "auction"].includes(view.stage.type);
  const finished = view.stage.type === "finished";
  return (
    <Card size="sm" className={className}>
      {view.stage.type !== "lobby" && (
        <CardContent className="flex items-end justify-between gap-2 border-b pb-3">
          <div>
            <div className="text-xs text-muted-foreground">{t.room.yourMoney}</div>
            <div ref={balanceRef} className="origin-left text-2xl font-bold tabular-nums">
              <AnimatedNumber value={view.you.balance} format={n} />
            </div>
          </div>
          <Money amount={view.you.balance - view.you.startBalance} tone="auto" signed className="text-sm" />
        </CardContent>
      )}
      {/* Section 7.1: money above the per-game cap is set aside until the game ends. */}
      {inGame && view.you.reserve > 0 && (
        <CardContent className="border-b pb-3 text-xs text-muted-foreground">
          {t.room.inPlay({
            amount: <Money amount={view.you.balance - view.you.reserve} tone="price" />,
            reserve: <span className="font-medium tabular-nums">{n(view.you.reserve)}</span>,
            cap: n(GAME_STAKE_CAP),
          })}
        </CardContent>
      )}
      {/* Only you see your buffs while the game runs; the results show everyone's. */}
      {inGame && view.myBuffs.length > 0 && (
        <CardContent className="flex flex-col gap-1.5 border-b pb-3">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-violet-300">{t.buffs.mine}</span>
            <span className="text-muted-foreground">{t.buffs.mineHint}</span>
          </div>
          <ul className="flex flex-col gap-1">
            {view.myBuffs.map((b) => (
              <MotionIn as="li" variant="pop" key={b.buffId} className="flex items-start gap-1.5 text-sm">
                <SparklesIcon className="mt-0.5 size-3.5 shrink-0 text-violet-300" aria-hidden />
                <span className="min-w-0 flex-1">{text(b.title)}</span>
              </MotionIn>
            ))}
          </ul>
        </CardContent>
      )}
      <CardHeader>
        <CardTitle>{t.players.title(view.players.length)}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-1.5">
          {view.players.map((p, i) => (
            <MotionIn
              as="li"
              variant="slide"
              delay={i * 60}
              key={p.id}
              className={cn("flex items-center gap-2 text-sm", !p.connected && "text-muted-foreground")}
            >
              <span
                className={cn("size-2 shrink-0 rounded-full", p.connected ? "bg-emerald-500" : "bg-muted-foreground/40")}
                title={p.connected ? t.players.connected : t.players.disconnected}
              />
              <span className={cn("min-w-0 flex-1 truncate", p.id === view.you.id && "font-semibold")}>
                {p.name}
                {p.id === view.you.id && t.players.youSuffix}
              </span>
              {p.isHost && <CrownIcon className="size-3.5 text-amber-500" aria-label={t.players.host} />}
              {leaderId === p.id && (
                <MotionIn as="span" variant="pop" className="inline-flex">
                  <Badge className="bg-primary/15 text-primary">{t.players.leading}</Badge>
                </MotionIn>
              )}
              {view.stage.type !== "lobby" && (
                <span className="text-xs text-muted-foreground tabular-nums" title={t.players.cluesKnown}>
                  {t.players.clueCount(p.clueCount)}
                </span>
              )}
              {inGame && !p.playing && <Badge variant="outline">{t.players.sittingOut}</Badge>}
              {inGame && p.playing && (
                <CheckIcon
                  className={cn("size-4", p.acted ? "text-emerald-400" : "invisible")}
                  aria-label={p.acted ? t.players.done : undefined}
                />
              )}
              {finished && !p.canPlayNext && <Badge variant="outline">{t.players.sittingOut}</Badge>}
              {finished && p.canPlayNext && (
                <CheckIcon
                  className={cn("size-4", p.ready || p.isHost ? "text-emerald-400" : "invisible")}
                  aria-label={p.ready || p.isHost ? t.players.ready : undefined}
                />
              )}
            </MotionIn>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
