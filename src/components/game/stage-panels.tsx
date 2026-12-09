"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CopyIcon, GavelIcon, PackageOpenIcon, PlayIcon, TrophyIcon } from "lucide-react";
import { toast } from "sonner";
import { MysteryBoxGrid } from "@/components/boxes/mystery-box-grid";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { AuctionView, GameView, StageView } from "@/shared/game";
import {
  BOX_LOSS_SHARE_BP,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_RAISE,
  PERSONAL_CLUE_PURCHASE_LIMIT,
} from "@/shared/game-constants";
import { formatRateBp } from "@/shared/rarity-rates";
import { useI18n } from "@/i18n";
import type { Messages } from "@/i18n/messages/en";
import type { GameActions } from "./game-room";
import { BoxStatsCard } from "./box-stats";
import { Money } from "./money";
import { useBoxEstimate, ValueEstimate } from "./value-estimate";

const LOSS_SHARE_PERCENT = `${BOX_LOSS_SHARE_BP / 100}%`;

type PanelProps<T extends StageView["type"]> = {
  view: GameView;
  stage: Extract<StageView, { type: T }>;
  actions: GameActions;
};

export function StagePanel({ view, actions }: { view: GameView; actions: GameActions }) {
  const { stage } = view;
  const { t } = useI18n();
  // Keyed per phase so local input state resets when the phase changes.
  const key = `${view.round}-${stage.type}-${stage.type === "auction" ? stage.lot.kind : ""}`;
  const inGame = stage.type === "personal_purchase" || stage.type === "shared_reveal" || stage.type === "auction";
  if (inGame && !view.you.playing) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t.sittingOut.title}</CardTitle>
          <CardDescription>{t.sittingOut.description}</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  switch (stage.type) {
    case "lobby":
      return <LobbyPanel key={key} view={view} stage={stage} actions={actions} />;
    case "personal_purchase":
      return <PersonalPurchasePanel key={key} view={view} stage={stage} actions={actions} />;
    case "shared_reveal":
      return <SharedRevealPanel key={key} view={view} stage={stage} actions={actions} />;
    case "auction":
      return <AuctionPanel key={key} view={view} stage={stage} actions={actions} />;
    case "finished":
      return <FinishedPanel key={key} view={view} stage={stage} actions={actions} />;
    case "abandoned":
      return (
        <Card>
          <CardHeader>
            <CardTitle>{t.abandoned.title}</CardTitle>
            <CardDescription>{t.abandoned.description}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Link href="/" className={buttonVariants()}>
              {t.common.backToStart}
            </Link>
          </CardFooter>
        </Card>
      );
  }
}

function nameOf(view: GameView, playerId: string | null, t: Messages): string {
  if (!playerId) return t.common.nobody;
  if (playerId === view.you.id) return t.common.you;
  return view.players.find((p) => p.id === playerId)?.name ?? t.common.unknownPlayer;
}

// ---------------------------------------------------------------------------------------------------------
// Lobby
// ---------------------------------------------------------------------------------------------------------

function LobbyPanel({ view, actions }: PanelProps<"lobby">) {
  const isHost = view.hostId === view.you.id;
  const enough = view.players.length >= MIN_PLAYERS;
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/room/${view.code}`;
  const { t } = useI18n();

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t.lobby.linkCopied);
    } catch {
      toast.error(t.lobby.copyFailed);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.lobby.title}</CardTitle>
        <CardDescription>
          {t.lobby.description({
            code: <span className="font-mono font-semibold tracking-widest text-foreground">{view.code}</span>,
            min: MIN_PLAYERS,
            max: MAX_PLAYERS,
          })}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex gap-2">
          <Input readOnly value={link} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
          <Button variant="outline" onClick={copyLink}>
            <CopyIcon /> {t.lobby.copy}
          </Button>
        </div>
      </CardContent>
      <CardFooter>
        {isHost ? (
          <Button onClick={actions.start} disabled={!enough}>
            <PlayIcon /> {enough ? t.lobby.start : t.lobby.needMore(MIN_PLAYERS - view.players.length)}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">{t.lobby.waitingForHost}</p>
        )}
      </CardFooter>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Personal purchase & shared reveal
// ---------------------------------------------------------------------------------------------------------

function DoneFooter({ view, actions, label }: { view: GameView; actions: GameActions; label: string }) {
  const me = view.players.find((p) => p.id === view.you.id);
  const { t } = useI18n();
  const playing = view.players.filter((p) => p.playing);
  const ready = playing.filter((p) => p.acted).length;
  return (
    <CardFooter className="justify-between gap-2">
      <span className="text-sm text-muted-foreground">{t.phase.playersReady(ready, playing.length)}</span>
      <Button onClick={actions.done} disabled={me?.acted}>
        {!me?.acted ? label : ready === playing.length ? t.phase.movingOn : t.phase.waitingForOthers}
      </Button>
    </CardFooter>
  );
}

function PersonalPurchasePanel({ view, stage, actions }: PanelProps<"personal_purchase">) {
  const answers = new Map(view.knownClues.map((c) => [c.clueId, c.text]));
  const boughtCount = stage.offers.filter((o) => o.bought).length;
  const limitReached = boughtCount >= PERSONAL_CLUE_PURCHASE_LIMIT;
  const { t, text } = useI18n();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.purchase.title(stage.round)}</CardTitle>
        <CardDescription>{t.purchase.description(PERSONAL_CLUE_PURCHASE_LIMIT)}</CardDescription>
      </CardHeader>
      <CardContent>
        {stage.offers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.purchase.noOffers}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-3">
            {stage.offers.map((offer) => {
              const affordable = view.you.balance >= offer.price;
              const blocked = !offer.bought && limitReached;
              return (
                <li
                  key={offer.clueId}
                  className={cn(
                    "flex flex-col gap-3 rounded-lg border p-3",
                    offer.bought && "border-emerald-500/50 bg-emerald-500/5",
                    blocked && "opacity-60",
                  )}
                >
                  <p className="flex-1 text-sm font-medium">{text(offer.title)}</p>
                  {offer.bought ? (
                    <>
                      <p className="text-sm">{answers.has(offer.clueId) && text(answers.get(offer.clueId)!)}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.purchase.paid(<Money amount={offer.price} tone="loss" />)}
                      </p>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => actions.buyClue(offer.clueId)}
                      disabled={!affordable || blocked}
                    >
                      {blocked ? t.purchase.limitReached : t.purchase.buyFor(<Money amount={offer.price} tone="price" />)}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
      <DoneFooter view={view} actions={actions} label={t.purchase.done} />
    </Card>
  );
}

function SharedRevealPanel({ view, stage, actions }: PanelProps<"shared_reveal">) {
  const { t, text } = useI18n();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.reveal.title(stage.round)}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg border bg-muted/40 p-4">
          <p className="text-sm text-muted-foreground">{text(stage.clue.title)}</p>
          <p className="text-lg font-semibold">{text(stage.clue.text)}</p>
        </div>
      </CardContent>
      <DoneFooter view={view} actions={actions} label={t.reveal.continue} />
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Auctions
// ---------------------------------------------------------------------------------------------------------

/** Parses a typed amount ("12,500" or "12.500" → 12500); null when not a whole non-negative number. */
function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[,.\s_]/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

function AuctionPanel({ view, stage, actions }: PanelProps<"auction">) {
  const { lot } = stage;
  const estimate = useBoxEstimate(view);
  const { t, text } = useI18n();
  const wonClue =
    lot.kind === "clue" && stage.step === "result" && stage.result?.winnerId === view.you.id
      ? view.knownClues.find((c) => c.source === "auction" && c.round === lot.round)
      : undefined;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GavelIcon className="size-5" aria-hidden />
          {lot.kind === "clue" ? t.auction.clueTitle(lot.round) : t.auction.boxTitle}
        </CardTitle>
        <CardDescription>
          {lot.kind === "clue"
            ? t.auction.clueDescription(<span className="font-medium text-foreground">{text(lot.title)}</span>)
            : t.auction.boxDescription}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {lot.kind === "box" && estimate && <ValueEstimate estimate={estimate} />}
        {stage.step === "sealed" && <SealedBidForm view={view} stage={stage} actions={actions} />}
        {stage.step === "live" && <LiveAuction view={view} stage={stage} actions={actions} />}
        {stage.step === "result" && stage.result && (
          <div className="rounded-lg border bg-muted/40 p-4 text-center">
            {stage.result.winnerId ? (
              <p className="text-lg">
                {t.auction.result({
                  name: <span className="font-semibold">{nameOf(view, stage.result.winnerId, t)}</span>,
                  you: stage.result.winnerId === view.you.id,
                  amount: <Money amount={stage.result.amount} tone="price" />,
                })}
              </p>
            ) : (
              <p className="text-lg">{t.auction.nobodyBid(lot.kind)}</p>
            )}
            {/* The clue the viewer just won: its answer, to read before the next round. */}
            {wonClue && <p className="mt-2 font-medium">{text(wonClue.text)}</p>}
          </div>
        )}
        {stage.sealedBids && <SealedBidsTable view={view} stage={stage} highlight={stage.step === "reveal"} />}
      </CardContent>
    </Card>
  );
}

function SealedBidForm({ view, stage, actions }: PanelProps<"auction">) {
  const [input, setInput] = useState("");
  const amount = parseAmount(input);
  const valid = amount !== null && amount <= view.you.balance;
  const { t, n } = useI18n();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) actions.sealedBid(amount);
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t.auction.sealedHelp}</p>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <Input
          inputMode="numeric"
          placeholder={`0 – ${n(view.you.balance)}`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-invalid={input !== "" && !valid}
          className="w-48 tabular-nums"
          autoFocus
        />
        <Button type="submit" disabled={!valid}>
          {stage.mySealedBid === null ? t.auction.placeSealed : t.auction.changeBid}
        </Button>
        {stage.mySealedBid !== 0 && (
          <Button type="button" variant="outline" onClick={() => actions.sealedBid(0)}>
            {t.auction.pass}
          </Button>
        )}
      </form>
      {stage.mySealedBid !== null && (
        <p className="text-sm">
          {t.auction.yourSealedBid}{" "}
          <span className="font-semibold tabular-nums">
            {stage.mySealedBid === 0 ? t.auction.passed : <Money amount={stage.mySealedBid} tone="price" />}
          </span>
        </p>
      )}
    </div>
  );
}

function LiveAuction({ view, stage, actions }: PanelProps<"auction">) {
  const step = MIN_RAISE[stage.lot.kind];
  const [input, setInput] = useState("");
  const typed = parseAmount(input);
  const isLeader = stage.leaderId === view.you.id;
  const { t, n } = useI18n();
  const passed = stage.passedIds.includes(view.you.id);
  const canAfford = view.you.balance >= stage.minNextBid;
  const canBid = !isLeader && !passed && canAfford;
  const quick = [stage.minNextBid, stage.minNextBid + 4 * step, stage.minNextBid + 9 * step].filter(
    (a) => a <= view.you.balance,
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    if (typed !== null) actions.raise(typed);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2 rounded-lg border bg-muted/40 p-4">
        <div>
          <div className="text-xs text-muted-foreground">{t.auction.currentPrice}</div>
          <Money amount={stage.price} tone="price" className="text-3xl font-bold" />
        </div>
        <div>
          <div className="text-xs text-muted-foreground">{t.auction.highestBidder}</div>
          <div className={cn("text-lg font-semibold", isLeader && "text-emerald-600")}>
            {stage.leaderId ? nameOf(view, stage.leaderId, t) : t.auction.noBids}
          </div>
        </div>
      </div>

      {isLeader ? (
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{t.auction.youLead}</p>
      ) : passed ? (
        <p className="text-sm text-muted-foreground">{t.auction.youDroppedOut}</p>
      ) : !canAfford ? (
        <p className="text-sm text-muted-foreground">{t.auction.cantAfford(n(stage.minNextBid))}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {quick.map((a) => (
              <Button key={a} onClick={() => actions.raise(a)} disabled={!canBid}>
                {t.auction.bid(n(a))}
              </Button>
            ))}
            <Button variant="outline" onClick={actions.pass}>
              {t.auction.dropOut}
            </Button>
          </div>
          <form onSubmit={submit} className="flex gap-2">
            <Input
              inputMode="numeric"
              placeholder={t.auction.orMore(n(stage.minNextBid))}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="w-48 tabular-nums"
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={typed === null || typed < stage.minNextBid || typed > view.you.balance}
            >
              {t.auction.bidAmount}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}

function SealedBidsTable({ view, stage, highlight }: { view: GameView; stage: AuctionView; highlight: boolean }) {
  const rows = [...(stage.sealedBids ?? [])].sort((a, b) => b.amount - a.amount);
  const { t } = useI18n();
  return (
    <div className={cn("rounded-lg border", highlight && "ring-2 ring-amber-400")}>
      <div className="px-3 pt-3 text-sm font-medium">{t.auction.sealedBids}</div>
      <Table>
        <TableBody>
          {rows.map((b) => (
            <TableRow key={b.playerId}>
              <TableCell>
                {nameOf(view, b.playerId, t)}
                {stage.passedIds.includes(b.playerId) && (
                  <Badge variant="outline" className="ml-2">
                    {t.auction.droppedOut}
                  </Badge>
                )}
              </TableCell>
              <TableCell className="text-right">
                {b.amount > 0 ? <Money amount={b.amount} tone="price" /> : <span className="text-muted-foreground">{t.auction.passed}</span>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------------------------------------

/** After a game: ready up for the next one in the same room (money carries over). */
function NextGameCard({ view, actions }: { view: GameView; actions: GameActions }) {
  const { t } = useI18n();
  const me = view.players.find((p) => p.id === view.you.id);
  const isHost = view.hostId === view.you.id;
  const next = view.players.filter((p) => p.canPlayNext);
  // The host's start counts as their ready.
  const readyCount = next.filter((p) => p.isHost || p.ready).length;
  const waiting = next.length - readyCount;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.nextGame.title}</CardTitle>
        <CardDescription>{t.nextGame.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {me?.canPlayNext ? (
          <p className="text-sm text-muted-foreground">{t.nextGame.readyCount(readyCount, next.length)}</p>
        ) : (
          view.you.balance <= 0 && <p className="text-sm text-muted-foreground">{t.nextGame.outOfMoney}</p>
        )}
      </CardContent>
      <CardFooter className="gap-2">
        {isHost ? (
          <Button onClick={actions.start} disabled={waiting > 0 || next.length < MIN_PLAYERS || !me?.canPlayNext}>
            <PlayIcon />{" "}
            {next.length < MIN_PLAYERS
              ? t.lobby.needMore(MIN_PLAYERS - next.length)
              : waiting > 0
                ? t.nextGame.waitingFor(waiting)
                : t.nextGame.start}
          </Button>
        ) : (
          <>
            {me?.canPlayNext && (
              <Button variant={me.ready ? "outline" : "default"} onClick={() => actions.setReady(!me.ready)}>
                {me.ready ? t.nextGame.notReady : t.nextGame.ready}
              </Button>
            )}
            <span className="text-sm text-muted-foreground">{t.nextGame.waitingForHost}</span>
          </>
        )}
      </CardFooter>
    </Card>
  );
}

function FinishedPanel({ view, stage, actions }: PanelProps<"finished">) {
  const { box, boxResult } = stage;
  const { t, n } = useI18n();
  const winners = stage.winnerIds.map((id) => nameOf(view, id, t));
  const youWon = stage.winnerIds.includes(view.you.id);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <TrophyIcon className="size-6 text-amber-500" aria-hidden />
            {youWon ? (stage.winnerIds.length > 1 ? t.results.youTied : t.results.youWin) : t.results.othersWin(winners)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead>{t.results.player}</TableHead>
                <TableHead className="text-right">{t.results.spentOnClues}</TableHead>
                <TableHead className="text-right">{t.results.clues}</TableHead>
                <TableHead className="text-right">{t.results.finalMoney}</TableHead>
                <TableHead className="text-right">{t.results.gainLoss}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stage.standings.map((s, i) => (
                <TableRow key={s.playerId} data-state={s.playerId === view.you.id ? "selected" : undefined}>
                  <TableCell className="tabular-nums">{i + 1}</TableCell>
                  <TableCell className="font-medium">
                    {s.name}
                    {s.playerId === boxResult.winnerId && (
                      <Badge className="ml-2 bg-amber-100 text-amber-900">{t.results.boxBadge}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {s.spentOnClues > 0 ? <Money amount={s.spentOnClues} tone="loss" signed /> : <Money amount={0} tone="auto" />}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.clueCount}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{n(s.balance)}</TableCell>
                  <TableCell className="text-right">
                    <Money amount={s.balance - s.startBalance} tone="auto" signed />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {stage.finalCall && (
            <p className="mt-3 text-sm text-muted-foreground">
              {t.results.finalCallPenalty({
                name: nameOf(view, stage.finalCall.playerId, t),
                you: stage.finalCall.playerId === view.you.id,
                round: stage.finalCall.round,
                percent: `${n(stage.finalCall.penaltyBp / 100)}%`,
                amount: <Money amount={stage.finalCall.amount} tone="loss" signed />,
              })}
            </p>
          )}
        </CardContent>
        <CardFooter>
          <Link href="/" className={buttonVariants()}>
            {t.results.newGame}
          </Link>
        </CardFooter>
      </Card>

      <NextGameCard view={view} actions={actions} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PackageOpenIcon className="size-5" aria-hidden /> {t.results.boxTitle}
          </CardTitle>
          <CardDescription>
            {t.results.boxWorth({
              total: <span className="font-semibold text-foreground">{n(box.totalValue)}</span>,
              count: box.items.length,
              items: n(box.totalItemValue),
              cash: box.cashValue > 0 ? `${n(box.cashValue)} (${formatRateBp(box.cashRatioBp)})` : null,
            })}{" "}
            {boxResult.winnerId ? (
              <>
                {t.results.boxPaid({
                  name: nameOf(view, boxResult.winnerId, t),
                  amount: <Money amount={boxResult.amount} tone="price" />,
                  profit: box.totalValue >= boxResult.amount,
                  diff: <Money amount={box.totalValue - boxResult.amount} tone="auto" signed />,
                })}
                {boxResult.lossShare && (
                  <>
                    {" "}
                    {t.results.lossShared({
                      percent: LOSS_SHARE_PERCENT,
                      total: <Money amount={boxResult.lossShare.total} tone="gain" />,
                      each: <Money amount={boxResult.lossShare.each} tone="gain" signed />,
                    })}
                  </>
                )}
              </>
            ) : (
              t.results.nobodyBought
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MysteryBoxGrid
            width={box.width}
            height={box.height}
            items={box.items}
            tooltipLabels={t.itemTooltip}
            formatNumber={n}
            className="mx-auto max-w-[42rem]"
          />
        </CardContent>
      </Card>

      <BoxStatsCard box={box} />
    </div>
  );
}
