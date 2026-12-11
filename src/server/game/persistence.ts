// Database writes for live games. The in-memory GameRoom is authoritative while a game runs; this module
// records it: game lifecycle, seats, clues and grants, auctions and bids, and the money ledger.
// Every balance change goes through applyMoney, which writes the transaction row and the balance together.
import { eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  auctions,
  bids,
  buffPurchases,
  clueGrants,
  clues,
  gamePlayers,
  games,
  players,
  transactions,
} from "@/server/db/schema";
import type { BuffContent, BuffResult } from "@/shared/buffs";
import type { ClueContent } from "@/shared/clues";
import type { AuctionType, BoxPart, CluePhase, GamePhase, TransactionReason } from "@/shared/game-constants";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export function isRoomCodeTaken(code: string): boolean {
  return !!getDb().select({ id: games.id }).from(games).where(eq(games.roomCode, code)).get();
}

export function createGame(roomCode: string): string {
  return getDb().insert(games).values({ roomCode }).returning({ id: games.id }).get().id;
}

/** Marks games left running by a previous server process as abandoned (rooms live in memory only). */
export function abandonStaleGames(): number {
  return getDb()
    .update(games)
    .set({ status: "abandoned", currentPhase: null, finishedAt: new Date() })
    .where(inArray(games.status, ["lobby", "in_progress"]))
    .run().changes;
}

export function upsertPlayer(id: string, name: string) {
  getDb()
    .insert(players)
    .values({ id, name })
    .onConflictDoUpdate({ target: players.id, set: { name } })
    .run();
}

export function addGamePlayer(gameId: string, playerId: string): string {
  return getDb().insert(gamePlayers).values({ gameId, playerId }).returning({ id: gamePlayers.id }).get().id;
}

/** Only while the game is in the lobby: nothing references the seat yet. */
export function removeGamePlayer(gamePlayerId: string) {
  getDb().delete(gamePlayers).where(eq(gamePlayers.id, gamePlayerId)).run();
}

function applyMoneyTx(
  tx: Tx,
  gamePlayerId: string,
  amount: number,
  reason: TransactionReason,
  refs: { clueId?: string; auctionId?: string; buffPurchaseId?: string } = {},
) {
  tx.insert(transactions).values({ gamePlayerId, amount, reason, ...refs }).run();
  tx.update(gamePlayers)
    .set({ balance: sql`${gamePlayers.balance} + ${amount}` })
    .where(eq(gamePlayers.id, gamePlayerId))
    .run();
}

/** Signed balance change plus its ledger row, in one DB transaction. */
export function applyMoney(
  gamePlayerId: string,
  amount: number,
  reason: TransactionReason,
  refs: { clueId?: string; auctionId?: string; buffPurchaseId?: string } = {},
) {
  getDb().transaction((tx) => applyMoneyTx(tx, gamePlayerId, amount, reason, refs));
}

/** Each seat starts with its own money (the starting balance, or what the player kept from the last game). */
export function startGame(gameId: string, seats: { gamePlayerId: string; balance: number }[]) {
  getDb().transaction((tx) => {
    tx.update(games)
      .set({ status: "in_progress", startedAt: new Date(), currentRound: 1, currentPhase: "personal_purchase" })
      .where(eq(games.id, gameId))
      .run();
    for (const { gamePlayerId, balance } of seats) applyMoneyTx(tx, gamePlayerId, balance, "initial_balance");
  });
}

export function setPhase(gameId: string, round: number, phase: GamePhase) {
  getDb().update(games).set({ currentRound: round, currentPhase: phase }).where(eq(games.id, gameId)).run();
}

export function finishGame(gameId: string) {
  getDb()
    .update(games)
    .set({ status: "finished", currentPhase: "reveal", finishedAt: new Date() })
    .where(eq(games.id, gameId))
    .run();
}

export function abandonGame(gameId: string) {
  getDb()
    .update(games)
    .set({ status: "abandoned", currentPhase: null, finishedAt: new Date() })
    .where(eq(games.id, gameId))
    .run();
}

export function insertClue(gameId: string, round: number, phase: CluePhase, content: ClueContent): string {
  return getDb().insert(clues).values({ gameId, round, phase, content }).returning({ id: clues.id }).get().id;
}

/** Grants a free clue (shared reveal) to every given seat. */
export function grantClueToAll(clueId: string, gamePlayerIds: string[]) {
  if (gamePlayerIds.length === 0) return;
  getDb()
    .insert(clueGrants)
    .values(gamePlayerIds.map((gamePlayerId) => ({ clueId, gamePlayerId, pricePaid: 0 })))
    .run();
}

/** Personal purchase: pay and get the clue. */
export function purchaseClue(clueId: string, gamePlayerId: string, price: number) {
  getDb().transaction((tx) => {
    tx.insert(clueGrants).values({ clueId, gamePlayerId, pricePaid: price }).run();
    if (price > 0) applyMoneyTx(tx, gamePlayerId, -price, "clue_purchase", { clueId });
  });
}

/** Personal purchase: pay for a buff (`price`: what the player pays, 0 for a free purchase). Returns the purchase id. */
export function purchaseBuff(gamePlayerId: string, round: number, content: BuffContent, price: number): string {
  return getDb().transaction((tx) => {
    const id = tx
      .insert(buffPurchases)
      .values({ gamePlayerId, round, content, pricePaid: price })
      .returning({ id: buffPurchases.id })
      .get().id;
    if (price > 0) applyMoneyTx(tx, gamePlayerId, -price, "buff_purchase", { buffPurchaseId: id });
    return id;
  });
}

/**
 * At the reveal: what each applied buff did, and the bonuses it paid. A buff on a cut item can pay both halves'
 * winners (section 7.9), so payouts are listed separately from the buff they come from.
 */
export function settleBuffs(
  results: { buffPurchaseId: string; result: BuffResult }[],
  payouts: { gamePlayerId: string; buffPurchaseId: string; amount: number }[],
) {
  getDb().transaction((tx) => {
    for (const { buffPurchaseId, result } of results) {
      tx.update(buffPurchases).set({ result }).where(eq(buffPurchases.id, buffPurchaseId)).run();
    }
    for (const { gamePlayerId, buffPurchaseId, amount } of payouts) {
      if (amount > 0) applyMoneyTx(tx, gamePlayerId, amount, "buff_bonus", { buffPurchaseId });
    }
  });
}

export function createAuction(
  gameId: string,
  type: AuctionType,
  round: number | null,
  clueId: string | null,
  part: BoxPart | null = null,
): string {
  return getDb()
    .insert(auctions)
    .values({ gameId, type, round, clueId, part, status: "open", openedAt: new Date() })
    .returning({ id: auctions.id })
    .get().id;
}

export function insertBids(auctionId: string, entries: { gamePlayerId: string; amount: number }[]) {
  const rows = entries.filter((e) => e.amount > 0).map((e) => ({ auctionId, ...e }));
  if (rows.length > 0) getDb().insert(bids).values(rows).run();
}

/**
 * Closes an auction and charges the winner: the price, plus the bank's fee for a box auction (`box_fee`). A clue
 * auction's winner gets the clue. A box auction's winner is paid the part's value only at the reveal
 * (settleBoxSale), so nobody learns a half's value before the other is sold.
 */
export function settleAuction({
  auctionId,
  type,
  clueId,
  winner,
}: {
  auctionId: string;
  type: AuctionType;
  clueId: string | null;
  winner: { gamePlayerId: string; amount: number; fee: number } | null;
}) {
  getDb().transaction((tx) => {
    tx.update(auctions)
      .set({
        status: "closed",
        closedAt: new Date(),
        winnerGamePlayerId: winner?.gamePlayerId ?? null,
        winningAmount: winner?.amount ?? null,
      })
      .where(eq(auctions.id, auctionId))
      .run();
    if (!winner) return;
    if (winner.amount > 0) {
      applyMoneyTx(tx, winner.gamePlayerId, -winner.amount, type === "clue" ? "clue_auction" : "box_auction", {
        auctionId,
        clueId: clueId ?? undefined,
      });
    }
    if (winner.fee > 0) applyMoneyTx(tx, winner.gamePlayerId, -winner.fee, "box_fee", { auctionId });
    if (type === "clue" && clueId) {
      tx.insert(clueGrants).values({ clueId, gamePlayerId: winner.gamePlayerId, pricePaid: winner.amount }).run();
    }
  });
}

/**
 * At the reveal: a sold box part pays its value and its collection bonus to its winner, and each other player's
 * share of any loss.
 */
export function settleBoxSale({
  auctionId,
  winnerGamePlayerId,
  value,
  collectionBonus,
  lossShares,
}: {
  auctionId: string;
  winnerGamePlayerId: string;
  value: number;
  collectionBonus: number;
  lossShares: { gamePlayerId: string; amount: number }[];
}) {
  getDb().transaction((tx) => {
    if (value > 0) applyMoneyTx(tx, winnerGamePlayerId, value, "box_payout", { auctionId });
    if (collectionBonus > 0) applyMoneyTx(tx, winnerGamePlayerId, collectionBonus, "collection_bonus", { auctionId });
    for (const share of lossShares) {
      if (share.amount > 0) applyMoneyTx(tx, share.gamePlayerId, share.amount, "box_loss_share", { auctionId });
    }
  });
}
