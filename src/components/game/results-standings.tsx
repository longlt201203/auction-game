"use client";

// The results' money statistics: the game's standings, each player's money flow, and the room ranking.
import { Fragment, useState, type ReactNode } from "react";
import { ChevronDownIcon, UsersIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { MONEY_FLOW_KEYS, type GameView, type MoneyFlow, type Standing, type StageView } from "@/shared/game";
import { Money } from "./money";

type Finished = Extract<StageView, { type: "finished" }>;

/** The money a player spent this game on clues and buffs (a positive amount). */
function spentOnIntel(flow: MoneyFlow): number {
  return -(flow.clues + flow.buffs);
}

/**
 * The game's standings, richest first. Each row opens a breakdown of where the player's money went; the viewer's
 * own row starts open.
 */
export function StandingsTable({ view, stage, badges }: {
  view: GameView;
  stage: Finished;
  /** Extra badges after a player's name (box parts, investment fund). */
  badges: (playerId: string) => ReactNode;
}) {
  const { t, n } = useI18n();
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([view.you.id]));
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">#</TableHead>
            <TableHead>{t.results.player}</TableHead>
            <TableHead className="text-right">{t.results.spentOnClues}</TableHead>
            <TableHead className="text-right">{t.results.finalMoney}</TableHead>
            <TableHead className="text-right">{t.results.gainLoss}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {stage.standings.map((s) => {
            const expanded = open.has(s.playerId);
            const spent = spentOnIntel(s.flow);
            return (
              <Fragment key={s.playerId}>
                <TableRow
                  data-state={s.playerId === view.you.id ? "selected" : undefined}
                  aria-expanded={expanded}
                  className="cursor-pointer"
                  onClick={() => toggle(s.playerId)}
                >
                  <TableCell className="tabular-nums">{s.rank}</TableCell>
                  <TableCell className="font-medium">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-left"
                      aria-label={t.results.breakdownToggle(s.name)}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(s.playerId);
                      }}
                    >
                      <ChevronDownIcon
                        className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", !expanded && "-rotate-90")}
                        aria-hidden
                      />
                      {s.name}
                    </button>
                    {badges(s.playerId)}
                  </TableCell>
                  <TableCell className="text-right">
                    {spent > 0 ? <Money amount={spent} tone="loss" signed /> : <Money amount={0} tone="auto" />}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{n(s.balance)}</TableCell>
                  <TableCell className="text-right">
                    <Money amount={s.balance - s.startBalance} tone="auto" signed />
                  </TableCell>
                </TableRow>
                {expanded && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={5} className="whitespace-normal bg-muted/20 p-3">
                      <MoneyBreakdown standing={s} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
      <p className="mt-2 text-xs text-muted-foreground">{t.results.breakdownHint}</p>
    </>
  );
}

/** One player's money this game: what came in, what went out, the net and the return on what they spent. */
function MoneyBreakdown({ standing: s }: { standing: Standing }) {
  const { t, n } = useI18n();
  const lines = MONEY_FLOW_KEYS.map((key) => ({ key, amount: s.flow[key] })).filter((x) => x.amount !== 0);
  const moneyIn = lines.filter((x) => x.amount > 0);
  const moneyOut = lines.filter((x) => x.amount < 0);
  const totalIn = moneyIn.reduce((sum, x) => sum + x.amount, 0);
  const totalOut = -moneyOut.reduce((sum, x) => sum + x.amount, 0);
  const gain = s.balance - s.startBalance;
  return (
    <div className="flex flex-col gap-3 text-sm">
      {totalIn + totalOut > 0 && (
        // In vs out, to scale: green for money in, red for money out.
        <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="bg-emerald-500/70" style={{ width: `${(totalIn / (totalIn + totalOut)) * 100}%` }} />
          <div className="bg-red-500/70" style={{ width: `${(totalOut / (totalIn + totalOut)) * 100}%` }} />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <FlowColumn title={t.results.moneyIn} total={totalIn} lines={moneyIn} tone="gain" />
        <FlowColumn title={t.results.moneyOut} total={totalOut} lines={moneyOut} tone="loss" />
      </div>
      <dl className="grid gap-x-4 gap-y-1 border-t pt-2 sm:grid-cols-2">
        <StatLine label={t.results.net}>
          <Money amount={gain} tone="auto" signed />
        </StatLine>
        {s.roiBp !== null && (
          <StatLine label={t.results.roi}>
            <span
              className={cn(
                "tabular-nums",
                s.roiBp > 0 ? "text-emerald-400" : s.roiBp < 0 ? "text-red-400" : "text-muted-foreground",
              )}
            >
              {s.roiBp > 0 ? "+" : s.roiBp < 0 ? "−" : ""}
              {n(Math.abs(s.roiBp) / 100)}%
            </span>
          </StatLine>
        )}
      </dl>
      <p className="text-xs text-muted-foreground">
        {t.results.counts({ clues: s.clueCount, buffs: s.buffCount })} ·{" "}
        {t.results.record({ games: s.record.games, wins: s.record.wins })}
      </p>
    </div>
  );
}

function FlowColumn({ title, total, lines, tone }: {
  title: string;
  total: number;
  lines: { key: keyof MoneyFlow; amount: number }[];
  tone: "gain" | "loss";
}) {
  const { t } = useI18n();
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 font-medium">
        <span>{title}</span>
        <Money amount={total} tone={total > 0 ? tone : "auto"} signed={total > 0} />
      </div>
      {lines.length === 0 ? (
        <p className="text-muted-foreground">{t.results.nothingMoved}</p>
      ) : (
        <dl className="flex flex-col gap-0.5">
          {lines.map((x) => (
            <StatLine key={x.key} label={t.results.flow[x.key]}>
              <Money amount={Math.abs(x.amount)} tone={tone} signed />
            </StatLine>
          ))}
        </dl>
      )}
    </div>
  );
}

function StatLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * Everyone who has played in the room, richest first, with their record over its games. Only worth showing once
 * the room has more history than this game's standings: a second game, or a player who sat this one out.
 */
export function RoomRankingCard({ view, stage }: { view: GameView; stage: Finished }) {
  const { t, n } = useI18n();
  const ranking = stage.roomRanking;
  if (!ranking.some((r) => r.record.games > 1 || !r.playedLast)) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UsersIcon className="size-4 text-primary" aria-hidden />
          {t.results.roomRanking}
        </CardTitle>
        <CardDescription>{t.results.roomRankingHint}</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead>{t.results.player}</TableHead>
              <TableHead className="text-right">{t.results.games}</TableHead>
              <TableHead className="text-right">{t.results.wins}</TableHead>
              <TableHead className="text-right">{t.results.totalProfit}</TableHead>
              <TableHead className="text-right">{t.results.bestGame}</TableHead>
              <TableHead className="text-right">{t.results.worstGame}</TableHead>
              <TableHead className="text-right">{t.results.money}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ranking.map((r) => (
              <TableRow key={r.playerId} data-state={r.playerId === view.you.id ? "selected" : undefined}>
                <TableCell className="tabular-nums">{r.rank}</TableCell>
                <TableCell className="font-medium">
                  {r.name}
                  {!r.playedLast && (
                    <Badge variant="outline" className="ml-2 text-muted-foreground">
                      {t.results.satOut}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{n(r.record.games)}</TableCell>
                <TableCell className="text-right tabular-nums">{n(r.record.wins)}</TableCell>
                <TableCell className="text-right">
                  <Money amount={r.record.profit} tone="auto" signed />
                </TableCell>
                <TableCell className="text-right">
                  <Money amount={r.record.best} tone="auto" signed />
                </TableCell>
                <TableCell className="text-right">
                  <Money amount={r.record.worst} tone="auto" signed />
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{n(r.balance)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
