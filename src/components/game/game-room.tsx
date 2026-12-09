"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckIcon, CrownIcon, LogOutIcon, TimerIcon, WifiOffIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSocket } from "@/hooks/use-socket";
import { usePlayerIdentity } from "@/lib/player-identity";
import { LanguageSwitcher, useI18n, type I18n } from "@/i18n";
import { ACK_TIMEOUT_MS, type GameClientSocket } from "@/lib/socket";
import { cn } from "@/lib/utils";
import type { GameView, KnownClue } from "@/shared/game";
import { CLUE_ROUNDS, STARTING_BALANCE } from "@/shared/game-constants";
import type { Ack, AckFailure } from "@/shared/socket-events";
import { stageLabel } from "./format";
import { Money } from "./money";
import { useBoxEstimate } from "./value-estimate";
import { NameForm } from "./name-form";
import { BoxIntelCard, ClueNumber, clueNumbers, type ClueFocus } from "./box-intel";
import { RarityReferenceCard } from "./rarity-reference";
import { CatalogCard } from "./catalog-card";
import { RulesCard } from "./rules-card";
import { StagePanel } from "./stage-panels";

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
    buyClue: (clueId: string) => s().emit("game:buy-clue", { clueId }, onAck),
    done: () => s().emit("game:done", onAck),
    sealedBid: (amount: number) => s().emit("auction:sealed-bid", { amount }, onAck),
    raise: (amount: number) => s().emit("auction:raise", { amount }, onAck),
    pass: () => s().emit("auction:pass", onAck),
  };
}

/** Seconds left until `endsAt`, ticking 4 times a second; null when there is no timer. */
function useSecondsLeft(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endsAt]);
  return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000));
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
            <LanguageSwitcher />
          </div>
          <CardDescription>{t.room.joinDescription}</CardDescription>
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
  const { t, n } = i18n;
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

  const secondsLeft = useSecondsLeft(state?.endsAt ?? null);
  const estimate = useBoxEstimate(state?.view ?? null);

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
  const inGame = view.stage.type !== "lobby";
  // The box view is for deciding bids; once the game ends the real box is shown instead.
  const showIntel = ["personal_purchase", "shared_reveal", "auction"].includes(view.stage.type);

  return (
    <div className="flex w-full max-w-6xl flex-col gap-4">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-card px-4 py-3">
        <div>
          <div className="text-xs text-muted-foreground">{t.room.game}</div>
          <div className="font-mono text-lg font-semibold tracking-widest">{view.code}</div>
        </div>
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
          <div className="truncate text-lg font-semibold">{stageLabel(view.stage, t)}</div>
        </div>
        {secondsLeft !== null && (
          <div className={cn("flex items-center gap-1.5 text-2xl font-semibold tabular-nums", secondsLeft <= 5 && "text-destructive")}>
            <TimerIcon className="size-5" aria-hidden />
            {secondsLeft}s
          </div>
        )}
        {inGame && (
          <div className="text-right">
            <div className="text-xs text-muted-foreground">{t.room.yourMoney}</div>
            <div className="text-lg font-semibold tabular-nums">{n(view.you.balance)}</div>
            <Money amount={view.you.balance - STARTING_BALANCE} tone="auto" signed className="text-xs" />
          </div>
        )}
        {!connected && (
          <Badge variant="destructive">
            <WifiOffIcon /> {t.room.reconnecting}
          </Badge>
        )}
        {/* Leaving is explicit (not an unmount effect, which Strict Mode would fire on mount in dev). */}
        <Link
          href="/"
          onClick={() => socket.emit("room:leave")}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <LogOutIcon /> {t.room.leave}
        </Link>
        <LanguageSwitcher />
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <StagePanel view={view} actions={actions} />
          {showIntel && <BoxIntelCard clues={view.knownClues} focus={focus} estimate={estimate} />}
        </div>
        <aside className="flex flex-col gap-4">
          <RulesCard />
          <PlayersCard view={view} />
          {inGame && view.valueModel && <RarityReferenceCard valueRanges={view.valueModel.valueRanges} />}
          {inGame && view.valueModel && <CatalogCard catalog={view.valueModel.catalog} />}
          {inGame && <KnownCluesCard clues={view.knownClues} focus={focus} />}
        </aside>
      </div>
    </div>
  );
}

function PlayersCard({ view }: { view: GameView }) {
  const { t } = useI18n();
  const leaderId = view.stage.type === "auction" ? view.stage.leaderId : null;
  const showActed = ["personal_purchase", "shared_reveal", "auction"].includes(view.stage.type);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{t.players.title(view.players.length)}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-1.5">
          {view.players.map((p) => (
            <li key={p.id} className={cn("flex items-center gap-2 text-sm", !p.connected && "text-muted-foreground")}>
              <span
                className={cn("size-2 shrink-0 rounded-full", p.connected ? "bg-emerald-500" : "bg-muted-foreground/40")}
                title={p.connected ? t.players.connected : t.players.disconnected}
              />
              <span className={cn("min-w-0 flex-1 truncate", p.id === view.you.id && "font-semibold")}>
                {p.name}
                {p.id === view.you.id && t.players.youSuffix}
              </span>
              {p.isHost && <CrownIcon className="size-3.5 text-amber-500" aria-label={t.players.host} />}
              {leaderId === p.id && <Badge className="bg-amber-100 text-amber-900">{t.players.leading}</Badge>}
              {view.stage.type !== "lobby" && (
                <span className="text-xs text-muted-foreground tabular-nums" title={t.players.cluesKnown}>
                  {t.players.clueCount(p.clueCount)}
                </span>
              )}
              {showActed && (
                <CheckIcon
                  className={cn("size-4", p.acted ? "text-emerald-600" : "invisible")}
                  aria-label={p.acted ? t.players.done : undefined}
                />
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function KnownCluesCard({ clues, focus }: { clues: KnownClue[]; focus: ClueFocus }) {
  const numbers = clueNumbers(clues);
  const { t, text } = useI18n();
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{t.clueList.title(clues.length)}</CardTitle>
        <CardDescription>{t.clueList.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {clues.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.clueList.empty}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {[...clues].reverse().map((c) => (
              <li
                key={c.clueId}
                onMouseEnter={() => focus.onFocusClue(c.clueId)}
                onMouseLeave={() => focus.onFocusClue(null)}
                className={cn(
                  "-mx-1.5 rounded-md px-1.5 py-1 text-sm transition-colors",
                  focus.focusedClueId === c.clueId && "bg-muted ring-1 ring-foreground/20",
                )}
              >
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ClueNumber n={numbers.get(c.clueId)} />
                  <span>{t.clueList.round(c.round)}</span>·<span>{t.clueList.source[c.source]}</span>
                  {c.pricePaid > 0 && <Money amount={c.pricePaid} tone="loss" signed className="ml-auto" />}
                </div>
                <div className="text-muted-foreground">{text(c.title)}</div>
                <div className="font-medium">{text(c.text)}</div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
