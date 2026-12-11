"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { CopyIcon, GavelIcon, PackageOpenIcon, PiggyBankIcon, PlayIcon, SearchIcon, SparklesIcon, TrophyIcon } from "lucide-react";
import { toast } from "sonner";
import { MysteryBoxGrid } from "@/components/boxes/mystery-box-grid";
import { useBoxReveal } from "@/components/boxes/use-box-reveal";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { animate } from "animejs";
import { burstConfetti, enter, pop, settle, useAnime, useAnimateOnChange } from "@/lib/motion";
import { MotionIn } from "@/components/motion";
import type { AuctionView, BidEvent, BoxSale, GameView, InvestmentFund, StageView } from "@/shared/game";
import type { PlacedItem } from "@/shared/boxes";
import type { RevealedBuff } from "@/shared/buffs";
import type { CatalogCollection } from "@/shared/collections";
import {
  BOX_LOSS_SHARE_BP,
  INVESTMENT_FUND_PAYOUT_BP,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_RAISE,
  PERSONAL_PURCHASE_LIMIT,
} from "@/shared/game-constants";
import { formatRateBp } from "@/shared/rarity-rates";
import { useI18n } from "@/i18n";
import type { Messages } from "@/i18n/messages/en";
import type { GameActions } from "./game-room";
import { BoxStatsCard } from "./box-stats";
import { BuffsCard, useBuffReveal } from "./buff-reveal";
import { CollectionBonusCard, useCollectionReveal } from "./results-collections";
import { Money } from "./money";
import { RoomRankingCard, StandingsTable } from "./results-standings";
import { useBoxEstimate, ValueEstimate } from "./value-estimate";
import { useRevealSounds } from "./use-game-sounds";

const LOSS_SHARE_PERCENT = `${BOX_LOSS_SHARE_BP / 100}%`;

type PanelProps<T extends StageView["type"]> = {
  view: GameView;
  stage: Extract<StageView, { type: T }>;
  actions: GameActions;
};

export function StagePanel({ view, actions }: { view: GameView; actions: GameActions }) {
  const { stage } = view;
  // Keyed per phase so local input state resets, and the panel animates in, when the phase changes.
  const key = `${view.round}-${stage.type}-${stage.type === "auction" ? auctionKey(stage) : ""}`;
  return (
    <MotionIn key={key}>
      <StageContent view={view} actions={actions} />
    </MotionIn>
  );
}

function StageContent({ view, actions }: { view: GameView; actions: GameActions }) {
  const { stage } = view;
  const { t } = useI18n();
  const key = `${view.round}-${stage.type}-${stage.type === "auction" ? auctionKey(stage) : ""}`;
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

/** The investment fund at the results (section 7.10): what went in, and who got its share. Nothing if empty. */
function InvestmentFundNote({ view, fund }: { view: GameView; fund: InvestmentFund }) {
  const { t, n } = useI18n();
  if (fund.total === 0) return null;
  const percent = `${n(INVESTMENT_FUND_PAYOUT_BP / 100)}%`;
  const total = <Money amount={fund.total} tone="price" />;
  return (
    <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
      <PiggyBankIcon className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden />
      <span>
        {fund.recipientIds.length > 0
          ? t.results.investmentFund({
              total,
              percent,
              payout: <Money amount={fund.payout} tone="gain" signed />,
              names: fund.recipientIds.map((id) => nameOf(view, id, t)),
            })
          : t.results.investmentFundKept({ total })}
      </span>
    </p>
  );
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
  // Buffs can add purchases (extra_purchases) or make the next ones free (free_purchases).
  const limitReached = stage.purchasesLeft === 0;
  const free = stage.freePurchases > 0;
  const canPay = (price: number) => free || view.you.balance - view.you.reserve >= price;
  const [tab, setTab] = useState<"clues" | "buffs">("clues");
  const { t, text } = useI18n();
  const tabs = [
    { id: "clues", label: t.purchase.tabs.clues, icon: SearchIcon },
    { id: "buffs", label: t.purchase.tabs.buffs, icon: SparklesIcon },
  ] as const;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.purchase.title(stage.round)}</CardTitle>
        <CardDescription>
          {t.purchase.description(PERSONAL_PURCHASE_LIMIT)}
          {(stage.purchasesLeft > 1 || free) && (
            <span className="mt-1 block text-violet-300">
              {[stage.purchasesLeft > 1 && t.purchase.purchasesLeft(stage.purchasesLeft), free && t.purchase.freeLeft(stage.freePurchases)]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {/* Clues or buffs: the same purchase, so switching back and forth keeps the limit. */}
        <div role="tablist" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                tab === id && "bg-card text-foreground shadow-sm",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        {tab === "clues" ? (
          stage.offers.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.purchase.noOffers}</p>
          ) : (
            // Offers are dealt in like cards, one above the other: the question, then its price.
            <MotionIn key="clues" as="ul" variant="flip" stagger={110} delay={150} className="flex flex-col gap-2">
              {stage.offers.map((offer) => (
                <OfferRow
                  key={offer.clueId}
                  title={text(offer.title)}
                  detail={offer.bought && answers.has(offer.clueId) ? text(answers.get(offer.clueId)!) : null}
                  price={offer.pricePaid ?? offer.price}
                  bought={offer.bought}
                  free={free}
                  blocked={!offer.bought && limitReached}
                  affordable={canPay(offer.price)}
                  onBuy={() => actions.buyClue(offer.clueId)}
                />
              ))}
            </MotionIn>
          )
        ) : (
          <>
            <p className="text-xs text-muted-foreground">{t.purchase.buffNote}</p>
            {stage.buffOffers.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.purchase.noBuffOffers}</p>
            ) : (
              <MotionIn key="buffs" as="ul" variant="flip" stagger={110} delay={100} className="flex flex-col gap-2">
                {stage.buffOffers.map((offer) => (
                  <OfferRow
                    key={offer.buffId}
                    icon={<SparklesIcon className="size-4 shrink-0 text-violet-300" aria-hidden />}
                    title={text(offer.title)}
                    detail={null}
                    price={offer.pricePaid ?? offer.price}
                    bought={offer.bought}
                    free={free}
                    blocked={!offer.bought && limitReached}
                    affordable={canPay(offer.price)}
                    onBuy={() => actions.buyBuff(offer.buffId)}
                  />
                ))}
              </MotionIn>
            )}
          </>
        )}
      </CardContent>
      <DoneFooter view={view} actions={actions} label={t.purchase.done} />
    </Card>
  );
}

/** One clue or buff offer: what it is, then its price button (or what was paid once bought). */
function OfferRow({
  icon,
  title,
  detail,
  price,
  bought,
  free,
  blocked,
  affordable,
  onBuy,
}: {
  icon?: ReactNode;
  title: string;
  /** Shown once bought (a clue's answer). */
  detail: string | null;
  price: number;
  bought: boolean;
  /** The player's next purchase costs nothing (a free_purchases buff). */
  free: boolean;
  /** The round's purchase is used up. */
  blocked: boolean;
  affordable: boolean;
  onBuy: () => void;
}) {
  const { t } = useI18n();
  return (
    <OfferCard
      bought={bought}
      className={cn(
        "flex items-center gap-3 rounded-lg border bg-card p-3",
        bought && "border-emerald-500/50 bg-emerald-500/5",
        blocked && "opacity-60",
      )}
    >
      {icon}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm font-medium">{title}</p>
        {detail && <p className="text-sm text-emerald-300">{detail}</p>}
      </div>
      {bought ? (
        <p className="shrink-0 text-xs text-muted-foreground">{t.purchase.paid(<Money amount={price} tone="loss" />)}</p>
      ) : (
        <Button variant="outline" className="shrink-0" onClick={onBuy} disabled={!affordable || blocked}>
          {blocked ? (
            t.purchase.limitReached
          ) : free && price > 0 ? (
            <span className="flex items-center gap-1.5">
              <span className="text-muted-foreground line-through">
                <Money amount={price} tone="price" />
              </span>
              <span className="text-violet-300">{t.purchase.free}</span>
            </span>
          ) : (
            <Money amount={price} tone="price" />
          )}
        </Button>
      )}
    </OfferCard>
  );
}

/** A clue offer; pops with a green ripple when it is bought. */
function OfferCard({ bought, className, children }: { bought: boolean; className: string; children: ReactNode }) {
  const ref = useAnimateOnChange<HTMLLIElement>(
    bought,
    (el) => {
      pop(el, 1.06);
      animate(el, {
        boxShadow: ["0 0 0 0px rgba(52, 211, 153, 0.6)", "0 0 0 14px rgba(52, 211, 153, 0)"],
        duration: 700,
        ease: "outQuad",
        onComplete: settle,
      });
    },
    bought,
  );
  return (
    <li ref={ref} className={className}>
      {children}
    </li>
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
        {/* The shared clue is turned over like a card. */}
        <MotionIn variant="flip" delay={200} className="rounded-lg border border-primary/40 bg-primary/5 p-4">
          <p className="text-sm text-muted-foreground">{text(stage.clue.title)}</p>
          <p className="text-lg font-semibold">{text(stage.clue.text)}</p>
        </MotionIn>
      </CardContent>
      <DoneFooter view={view} actions={actions} label={t.reveal.continue} />
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Auctions
// ---------------------------------------------------------------------------------------------------------

/** Tells auctions apart for remounting: each half of the box is its own auction. */
function auctionKey(stage: Extract<StageView, { type: "auction" }>): string {
  return stage.lot.kind === "box" ? `box-${stage.lot.part}` : "clue";
}

/** Parses a typed amount ("12,500" or "12.500" → 12500); null when not a whole non-negative number. */
function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[,.\s_]/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

function AuctionPanel({ view, stage, actions }: PanelProps<"auction">) {
  const { lot } = stage;
  const estimate = useBoxEstimate(view);
  const { t, n, text } = useI18n();
  const wonClue =
    lot.kind === "clue" && stage.step === "result" && stage.result?.winnerId === view.you.id
      ? view.knownClues.find((c) => c.source === "auction" && c.round === lot.round)
      : undefined;
  // The gavel comes down when the result is in.
  const gavelRef = useAnimateOnChange<SVGSVGElement>(
    stage.step,
    (el) =>
      animate(el, {
        rotate: [
          { to: -45, duration: 220, ease: "outQuad" },
          { to: 12, duration: 120, ease: "inQuad" },
          { to: 0, duration: 600, ease: "outElastic(1, .4)" },
        ],
        onComplete: settle,
      }),
    stage.step === "result",
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GavelIcon ref={gavelRef} className="size-5 origin-bottom-left" aria-hidden />
          {lot.kind === "clue"
            ? t.auction.clueTitle(lot.round)
            : lot.part === "whole"
              ? t.auction.boxTitle
              : t.auction.boxPartTitle(lot.part, lot.parts.indexOf(lot.part) + 1, lot.parts.length)}
        </CardTitle>
        {lot.kind === "clue" ? (
          <div className="mt-2 rounded-lg border border-primary/40 bg-primary/10 px-4 py-3">
            <p className="text-xs font-medium tracking-wide text-primary uppercase">{t.auction.clueLabel}</p>
            <p className="mt-1 text-xl leading-snug font-semibold text-balance text-foreground sm:text-2xl">
              {text(lot.title)}
            </p>
          </div>
        ) : (
          <CardDescription>
            {lot.part === "whole" ? t.auction.boxDescription : t.auction.boxPartDescription(lot.part)}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {lot.kind === "box" &&
          lot.earlier.map((sale) => (
            <p key={sale.part} className="rounded-lg border px-3 py-2 text-sm">
              {sale.winnerId
                ? t.auction.earlierSale({
                    part: sale.part,
                    name: <span className="font-semibold">{nameOf(view, sale.winnerId, t)}</span>,
                    amount: <Money amount={sale.amount} tone="price" />,
                  })
                : t.auction.earlierUnsold(sale.part)}
            </p>
          ))}
        {lot.kind === "box" && (stage.step === "sealed" || stage.step === "live") && (
          <p className="text-sm text-muted-foreground">
            {t.auction.boxFee({
              percent: `${n(lot.feeBp / 100)}%`,
              max: <Money amount={stage.maxBid} tone="price" />,
            })}
          </p>
        )}
        {lot.kind === "box" && estimate && (
          <div>
            <ValueEstimate estimate={estimate} />
            {lot.part !== "whole" && <p className="mt-1 text-xs text-muted-foreground">{t.auction.estimateWholeBox}</p>}
          </div>
        )}
        {stage.step === "sealed" && <SealedBidForm view={view} stage={stage} actions={actions} />}
        {stage.step === "live" && <LiveAuction view={view} stage={stage} actions={actions} />}
        {stage.step === "result" && stage.result && (
          <MotionIn variant="pop" className="rounded-lg border border-primary/40 bg-primary/5 p-4 text-center">
            {stage.result.winnerId ? (
              <p className="text-lg">
                {t.auction.result({
                  name: <span className="font-semibold">{nameOf(view, stage.result.winnerId, t)}</span>,
                  you: stage.result.winnerId === view.you.id,
                  amount: <Money amount={stage.result.amount} tone="price" />,
                })}
              </p>
            ) : (
              <p className="text-lg">
                {lot.kind === "box" && lot.part !== "whole" ? t.auction.nobodyBidPart(lot.part) : t.auction.nobodyBid(lot.kind)}
              </p>
            )}
            {/* The clue the viewer just won: its answer, to read before the next round. */}
            {wonClue && <p className="mt-2 font-medium">{text(wonClue.text)}</p>}
          </MotionIn>
        )}
        {(stage.step === "live" || stage.step === "result") && stage.history.length > 0 && (
          <BidHistory view={view} history={stage.history} />
        )}
        {stage.sealedBids && <SealedBidsTable view={view} stage={stage} highlight={stage.step === "reveal"} />}
      </CardContent>
    </Card>
  );
}

function SealedBidForm({ stage, actions }: PanelProps<"auction">) {
  const [input, setInput] = useState("");
  const amount = parseAmount(input);
  const valid = amount !== null && amount <= stage.maxBid;
  const { t, n } = useI18n();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) actions.sealedBid(amount);
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t.auction.sealedHelp(stage.lot.kind)}</p>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <Input
          inputMode="numeric"
          placeholder={`0 – ${n(stage.maxBid)}`}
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
  const canAfford = stage.maxBid >= stage.minNextBid;
  const bidsLeft = stage.bidsLeft[view.you.id] ?? null;
  const outOfBids = bidsLeft === 0;
  const canBid = !isLeader && !passed && canAfford && !outOfBids;
  const quick = [stage.minNextBid, stage.minNextBid + 4 * step, stage.minNextBid + 9 * step].filter(
    (a) => a <= stage.maxBid,
  );
  // Every new bid bumps the price, and a new leader pops in.
  const priceRef = useAnimateOnChange<HTMLDivElement>(stage.price, (el) => pop(el, 1.2));
  const leaderRef = useAnimateOnChange<HTMLDivElement>(stage.leaderId, (el) => enter(el, "pop"));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (typed !== null) actions.raise(typed);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2 rounded-lg border bg-muted/40 p-4">
        <div>
          <div className="text-xs text-muted-foreground">{t.auction.currentPrice}</div>
          <div ref={priceRef} className="origin-left">
            <Money amount={stage.price} tone="price" className="text-3xl font-bold" />
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">{t.auction.highestBidder}</div>
          <div ref={leaderRef} className={cn("origin-left text-lg font-semibold", isLeader && "text-emerald-400")}>
            {stage.leaderId ? nameOf(view, stage.leaderId, t) : t.auction.noBids}
          </div>
        </div>
        {bidsLeft !== null && (
          <div>
            <div className="text-xs text-muted-foreground">{t.auction.yourBidsLeft}</div>
            <div className={cn("text-lg font-semibold tabular-nums", bidsLeft <= 1 && "text-amber-400", outOfBids && "text-red-400")}>
              {bidsLeft} / {stage.bidLimit}
            </div>
          </div>
        )}
      </div>

      {isLeader ? (
        <MotionIn as="span" variant="pop" className="block origin-left text-sm font-medium text-emerald-400">
          {t.auction.youLead}
        </MotionIn>
      ) : passed ? (
        <p className="text-sm text-muted-foreground">{t.auction.youDroppedOut}</p>
      ) : outOfBids ? (
        <p className="text-sm text-muted-foreground">{t.auction.outOfBids(stage.bidLimit)}</p>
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
              disabled={typed === null || typed < stage.minNextBid || typed > stage.maxBid}
            >
              {t.auction.bidAmount}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}

/** m:ss since the live auction started. */
function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Every opening, raise and drop-out of the live auction, newest first, so players can read each other. */
function BidHistory({ view, history }: { view: GameView; history: BidEvent[] }) {
  const { t } = useI18n();
  const raises = history.filter((e) => e.type === "raise").length;
  // Newest first; a raise also shows how far it jumped over the price before it.
  const rows = history
    .map((event, i) => {
      const previous = history.slice(0, i).findLast((e) => e.type !== "pass");
      return { event, i, jump: event.type === "raise" && previous ? event.amount - previous.amount : null };
    })
    .reverse();
  return (
    <div className="rounded-lg border">
      <div className="flex items-baseline justify-between gap-2 px-3 pt-3 text-sm font-medium">
        {t.auction.bidHistory}
        <span className="text-xs font-normal text-muted-foreground">{t.auction.historyCount(raises)}</span>
      </div>
      <ol className="mt-2 max-h-56 overflow-y-auto pb-1 text-sm">
        {rows.map(({ event, i, jump }, row) => {
          const you = event.playerId === view.you.id;
          return (
            <li
              key={i}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5",
                row === 0 && "bg-primary/10",
                event.type === "pass" && "text-muted-foreground",
              )}
            >
              <span className="w-9 shrink-0 text-xs text-muted-foreground tabular-nums">{formatElapsed(event.at)}</span>
              {row === 0 ? (
                <MotionIn key={i} variant="slide" className="flex min-w-0 flex-1 items-center gap-2">
                  <HistoryLine event={event} jump={jump} you={you} name={nameOf(view, event.playerId, t)} />
                </MotionIn>
              ) : (
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <HistoryLine event={event} jump={jump} you={you} name={nameOf(view, event.playerId, t)} />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function HistoryLine({ event, jump, you, name }: { event: BidEvent; jump: number | null; you: boolean; name: string }) {
  const { t, n } = useI18n();
  return (
    <>
      <span className={cn("truncate font-medium", you && "text-emerald-400")}>{name}</span>
      <span className="shrink-0 text-muted-foreground">
        {event.type === "open" ? t.auction.historyOpen : event.type === "raise" ? t.auction.historyRaise : t.auction.historyPass}
      </span>
      {event.type !== "pass" && (
        <span className="ml-auto flex shrink-0 items-baseline gap-1.5">
          {jump !== null && <span className="text-xs text-muted-foreground tabular-nums">+{n(jump)}</span>}
          <Money amount={event.amount} tone="price" />
        </span>
      )}
    </>
  );
}

function SealedBidsTable({ view, stage, highlight }: { view: GameView; stage: AuctionView; highlight: boolean }) {
  const rows = [...(stage.sealedBids ?? [])].sort((a, b) => b.amount - a.amount);
  const { t } = useI18n();
  // At the reveal, bids are read out one by one, highest first.
  const ref = useAnime<HTMLDivElement>(
    (root) => {
      if (highlight) enter(root.querySelectorAll("tbody tr"), "slide", (i) => 150 + i * 160);
    },
    [highlight],
  );
  return (
    <div ref={ref} className={cn("rounded-lg border", highlight && "ring-2 ring-primary")}>
      <div className="px-3 pt-3 text-sm font-medium">{t.auction.sealedBids}</div>
      <Table>
        <TableBody>
          {rows.map((b) => (
            <TableRow key={b.playerId}>
              <TableCell>
                {nameOf(view, b.playerId, t)}
                {stage.passedIds.includes(b.playerId) ? (
                  <Badge variant="outline" className="ml-2">
                    {t.auction.droppedOut}
                  </Badge>
                ) : (
                  stage.step === "live" &&
                  stage.bidsLeft && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      {t.auction.bidsLeft(stage.bidsLeft[b.playerId] ?? 0)}
                    </span>
                  )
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

const NO_ITEMS: PlacedItem[] = [];
const NO_COLLECTIONS: CatalogCollection[] = [];
const NO_SALES: BoxSale[] = [];
const NO_SIZE = { width: 0, height: 0 };
const NO_BUFFS: RevealedBuff[] = [];

function FinishedPanel({ view, stage, actions }: PanelProps<"finished">) {
  const { t, n } = useI18n();
  const winners = stage.winnerIds.map((id) => nameOf(view, id, t));
  const youWon = stage.winnerIds.includes(view.you.id);
  return (
    <MotionIn stagger={150} className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Trophy celebrate={youWon} />
            {youWon ? (stage.winnerIds.length > 1 ? t.results.youTied : t.results.youWin) : t.results.othersWin(winners)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <StandingsTable
            view={view}
            stage={stage}
            badges={(playerId) => (
              <>
                {stage.boxSales
                  .filter((sale) => sale.winnerId === playerId)
                  .map((sale) => (
                    <Badge key={sale.part} className="ml-2 bg-primary/15 text-primary">
                      {t.results.partBadge(sale.part)}
                    </Badge>
                  ))}
                {stage.investmentFund.recipientIds.includes(playerId) && (
                  <Badge className="ml-2 bg-emerald-500/15 text-emerald-300">{t.results.fundBadge}</Badge>
                )}
              </>
            )}
          />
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
          <InvestmentFundNote view={view} fund={stage.investmentFund} />
        </CardContent>
        <CardFooter>
          <Link href="/" className={buttonVariants()}>
            {t.results.newGame}
          </Link>
        </CardFooter>
      </Card>

      <RoomRankingCard view={view} stage={stage} />

      <NextGameCard view={view} actions={actions} />
    </MotionIn>
  );
}

/**
 * The opened mystery box at the end of the game: the room shows it in the centre, where the box grid is
 * during play, while FinishedPanel (standings, play again) is in the side column.
 */
export function FinishedBox({ view }: { view: GameView }) {
  const { t, n, text } = useI18n();
  const stage = view.stage.type === "finished" ? view.stage : null;
  const reveal = useBoxReveal(stage?.box.items ?? NO_ITEMS);
  // Then the winner's buffs change the opened box, one item at a time.
  const buffs = useBuffReveal(stage?.box.items ?? NO_ITEMS, stage?.buffs ?? NO_BUFFS, reveal.done);
  // Last, each sold part's collection bonus (on the box as generated, before buffs: section 7.12).
  const collections = useCollectionReveal(
    stage?.box.items ?? NO_ITEMS,
    view.valueModel?.collections ?? NO_COLLECTIONS,
    stage?.boxSales ?? NO_SALES,
    stage?.box ?? NO_SIZE,
    buffs.done,
  );
  const bonusEffect = collections.current ?? buffs.current;
  useRevealSounds(stage?.box.items ?? NO_ITEMS, reveal, bonusEffect);
  if (!stage) return null;
  const { box, boxSales } = stage;
  const split =
    boxSales.length > 1
      ? {
          parts: boxSales.map((sale) => sale.part),
          labels: Object.fromEntries(
            boxSales.map((sale) => [
              sale.part,
              `${t.results.partName(sale.part)} · ${sale.winnerId ? nameOf(view, sale.winnerId, t) : "—"}`,
            ]),
          ),
        }
      : undefined;
  return (
    <MotionIn stagger={150} className="flex flex-col gap-4">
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
            })}
            {boxSales.map((sale) => (
              <SaleSummary
                key={sale.part}
                view={view}
                sale={sale}
                halves={boxSales.length > 1}
                buffsDone={buffs.done}
                collectionsDone={collections.done}
              />
            ))}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="mx-auto flex w-full max-w-[min(48rem,calc(100dvh-7rem))] flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              {buffs.current && !buffs.done ? (
                <span className="font-medium text-violet-300">{t.results.buffApplying(text(buffs.current.title))}</span>
              ) : collections.current && !collections.done ? (
                <span className="font-medium text-cyan-300">
                  {t.results.collectionApplying({
                    name: collections.current.name,
                    percent: `${n(collections.current.bonusBp / 100)}%`,
                  })}
                </span>
              ) : reveal.done ? (
                t.results.revealDone(box.items.length)
              ) : (
                t.results.revealing(reveal.count, box.items.length)
              )}
              {" · "}
              <Money amount={reveal.revealedValue + buffs.bonus + collections.bonus} tone="gain" />
            </span>
            {!reveal.done && (
              <Button size="sm" variant="outline" onClick={reveal.skip}>
                {t.results.revealSkip}
              </Button>
            )}
          </div>
          <MysteryBoxGrid
            width={box.width}
            height={box.height}
            items={buffs.items}
            tooltipLabels={t.itemTooltip}
            formatNumber={n}
            reveal={reveal}
            buffEffect={bonusEffect}
            split={split}
            className="mx-auto max-w-[min(48rem,calc(100dvh-7rem))]"
          />
        </CardContent>
      </Card>

      {/* The statistics would give the box away, so they wait until it is fully open. */}
      {reveal.done && buffs.done && collections.done && (
        <MotionIn stagger={150} className="flex flex-col gap-4">
          <BuffsCard view={view} buffs={stage.buffs} />
          <CollectionBonusCard
            view={view}
            box={box}
            sales={boxSales}
            collections={view.valueModel?.collections ?? []}
          />
          <BoxStatsCard box={box} />
        </MotionIn>
      )}
    </MotionIn>
  );
}

/**
 * What one box sale came to at the reveal: price against the part's value, the buff bonus and any loss shared.
 * The whole box reads as before; each half gets its own line, starting with the half and its value.
 */
function SaleSummary({
  view,
  sale,
  halves,
  buffsDone,
  collectionsDone,
}: {
  view: GameView;
  sale: BoxSale;
  halves: boolean;
  buffsDone: boolean;
  collectionsDone: boolean;
}) {
  const { t } = useI18n();
  if (!sale.winnerId) {
    return <span className={halves ? "mt-1 block" : undefined}> {halves ? t.results.partUnsold(sale.part) : t.results.nobodyBought}</span>;
  }
  const name = nameOf(view, sale.winnerId, t);
  return (
    <span className={halves ? "mt-1 block" : undefined}>
      {" "}
      {halves && (
        <>
          {t.results.saleWorth({ part: sale.part, worth: <Money amount={sale.value} tone="gain" /> })}{" "}
        </>
      )}
      {t.results.boxPaid({
        name,
        amount: <Money amount={sale.amount} tone="price" />,
        profit: sale.value >= sale.amount,
        diff: <Money amount={sale.value - sale.amount} tone="auto" signed />,
      })}
      {sale.fee > 0 && (
        <>
          {" "}
          {t.results.feePaid(<Money amount={sale.fee} tone="loss" signed />)}
        </>
      )}
      {buffsDone && sale.buffBonus > 0 && (
        <>
          {" "}
          {t.results.buffBonus({ name, amount: <Money amount={sale.buffBonus} tone="gain" signed /> })}
        </>
      )}
      {collectionsDone && sale.collectionBonus > 0 && (
        <>
          {" "}
          {t.results.collectionBonus({ name, amount: <Money amount={sale.collectionBonus} tone="gain" signed /> })}
        </>
      )}
      {sale.lossShare && (
        <>
          {" "}
          {t.results.lossShared({
            percent: LOSS_SHARE_PERCENT,
            total: <Money amount={sale.lossShare.total} tone="gain" />,
            each: <Money amount={sale.lossShare.each} tone="gain" signed />,
          })}
        </>
      )}
    </span>
  );
}

/** The results trophy: it springs in, and for the winners it wiggles and bursts confetti. */
function Trophy({ celebrate }: { celebrate: boolean }) {
  const confettiFrom = useRef<HTMLSpanElement>(null);
  const ref = useAnime<HTMLSpanElement>(
    (el) => {
      animate(el, { scale: [0, 1], duration: 1100, delay: 250, ease: "outElastic(1, .5)" });
      if (celebrate) {
        animate(el, {
          rotate: [
            { to: -14, duration: 120 },
            { to: 12, duration: 120 },
            { to: -8, duration: 120 },
            { to: 0, duration: 200 },
          ],
          delay: 700,
          loop: 2,
          loopDelay: 900,
          ease: "inOutSine",
        });
      }
    },
    [celebrate],
  );
  useEffect(() => {
    if (!celebrate || !confettiFrom.current) return;
    const box = confettiFrom.current.getBoundingClientRect();
    return burstConfetti({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  }, [celebrate]);
  return (
    <span ref={ref} className="inline-flex">
      <span ref={confettiFrom} className="inline-flex">
        <TrophyIcon className="size-6 text-amber-400" aria-hidden />
      </span>
    </span>
  );
}
