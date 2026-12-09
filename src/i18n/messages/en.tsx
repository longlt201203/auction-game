// English UI text for the game screens. vi.tsx must provide the same keys (typed as Messages).
// Entries are strings, or functions for text with numbers or embedded elements (amounts are passed in
// already formatted, often as <Money> elements). Clue titles and answers are not here: see src/config/clues.json.
import type { ReactNode } from "react";

/** Rule numbers the rules text is built from (see src/components/game/rules-card.tsx). Amounts come formatted. */
export interface RuleParams {
  minPlayers: number;
  maxPlayers: number;
  start: string;
  rounds: number;
  offers: number;
  purchaseLimit: number;
  boxWidth: number;
  boxHeight: number;
  minRaiseClue: string;
  minRaiseBox: string;
  lossShare: string;
  /** Seconds. */
  purchaseSec: number;
  clueSealedSec: number;
  boxSealedSec: number;
  clueLiveSec: number;
  boxLiveSec: number;
}

export interface RuleSection {
  title: string;
  points: string[];
}

export const en = {
  common: {
    loading: "Loading…",
    backToStart: "Back to start",
    language: "Language",
    noResponse: "The server didn't respond. If you just changed server code, restart the dev server (bun run dev).",
    nobody: "Nobody",
    you: "You",
    unknownPlayer: "Unknown player",
  },
  home: {
    title: "Mystery Box Auction",
    description: (p: { min: number; max: number; money: string }) =>
      `${p.min}–${p.max} players, ${p.money} each. Gather clues over 4 rounds, then bid for the mystery box. The richest player at the end wins.`,
    yourName: "Your name",
    namePlaceholder: "e.g. Alex",
    enterNameFirst: "Enter your name first",
    create: "Create a game",
    creating: "Creating…",
    joinWithCode: "Or join with a code",
    join: "Join",
    connecting: "Connecting to the server…",
    admin: "Admin →",
  },
  room: {
    joinTitle: (code: string) => `Join game ${code}`,
    joinDescription: "Pick a name the other players will see.",
    cantJoin: (code: string) => `Can't join ${code}`,
    joining: "Joining…",
    connecting: "Connecting…",
    game: "Game",
    round: "Round",
    final: "Final",
    phase: "Phase",
    yourMoney: "Your money",
    reconnecting: "Reconnecting",
    leave: "Leave",
  },
  stages: {
    lobby: "Lobby",
    personal_purchase: "Personal clue purchase",
    shared_reveal: "Shared clue reveal",
    clueAuction: "Clue auction",
    boxAuction: "Mystery box auction",
    steps: { sealed: "sealed bids", reveal: "bids revealed", live: "live", result: "result" },
    finished: "Game over",
    abandoned: "Game abandoned",
  },
  players: {
    title: (n: number) => `Players (${n})`,
    connected: "Connected",
    disconnected: "Disconnected",
    youSuffix: " (you)",
    host: "Host",
    leading: "Leading",
    clueCount: (n: number) => `${n} clue${n === 1 ? "" : "s"}`,
    cluesKnown: "Clues known",
    done: "Done",
  },
  clueList: {
    title: (n: number) => `Your clues (${n})`,
    description: "Only you can see these answers.",
    empty: "No clues yet.",
    round: (n: number) => `Round ${n}`,
    source: { purchase: "Bought", shared: "Shared", auction: "Won" },
  },
  abandoned: {
    title: "This game was abandoned",
    description: "Everyone left, or the server restarted.",
  },
  lobby: {
    linkCopied: "Invite link copied",
    copyFailed: "Copy failed: share the code instead",
    title: "Waiting for players",
    description: (p: { code: ReactNode; min: number; max: number }): ReactNode => (
      <>
        Share the code {p.code} or the invite link. {p.min}–{p.max} players.
      </>
    ),
    copy: "Copy",
    rules: [
      "4 rounds. Each round: buy personal clues, see a shared clue, then bid for one more clue.",
      "Auctions start with sealed bids. All bids are then shown, and a live auction opens at the highest one.",
      "Finally everyone bids for the mystery box. Its winner pays their bid and receives the box's value.",
      "The richest player at the end wins.",
    ],
    start: "Start the game",
    needMore: (n: number) => `Need ${n} more player${n === 1 ? "" : "s"}`,
    waitingForHost: "Waiting for the host to start the game…",
  },
  phase: {
    playersReady: (ready: number, total: number) => `${ready} of ${total} players ready`,
    waitingForOthers: "Waiting for others…",
  },
  purchase: {
    title: (round: number) => `Round ${round}: buy clues`,
    description: (limit: number) =>
      `These clues are offered to you alone. You can buy ${limit === 1 ? "one of them" : `up to ${limit} of them`} this round; only you will see the answer.`,
    noOffers: "No clues are left to offer you.",
    paid: (amount: ReactNode): ReactNode => <>Paid {amount}</>,
    limitReached: "Limit reached",
    buyFor: (amount: ReactNode): ReactNode => <>Buy for {amount}</>,
    done: "I'm done buying",
  },
  reveal: {
    title: (round: number) => `Round ${round}: shared clue`,
    description: "Every player gets this clue for free.",
    continue: "Continue",
  },
  auction: {
    clueTitle: (round: number) => `Round ${round}: clue auction`,
    boxTitle: "Final auction: the mystery box",
    clueDescription: (title: ReactNode): ReactNode => (
      <>Up for auction: {title}. Only the winner sees the answer.</>
    ),
    boxDescription: (p: { width: number; height: number; lossShare: string }) =>
      `The ${p.width}×${p.height} box and everything in it. The winner pays their bid and receives the box's total value (items and cash). If they paid more than the box is worth, ${p.lossShare} of their loss is split equally among the other players.`,
    result: (p: { name: ReactNode; you: boolean; amount: ReactNode }): ReactNode => (
      <>
        {p.name} {p.you ? "win" : "wins"} for {p.amount}.
      </>
    ),
    nobodyBid: (lot: "clue" | "box") =>
      `Nobody bid. ${lot === "clue" ? "The clue stays hidden." : "The box goes unsold."}`,
    sealedHelp:
      "Submit a secret opening bid. When everyone has bid (or time runs out), all bids are shown and a live auction opens at the highest one. Bid 0 to pass.",
    placeSealed: "Place sealed bid",
    changeBid: "Change bid",
    pass: "Pass",
    yourSealedBid: "Your sealed bid:",
    passed: "pass",
    currentPrice: "Current price",
    highestBidder: "Highest bidder",
    noBids: "No bids yet",
    youLead: "You're the highest bidder. Each new bid resets the countdown.",
    youDroppedOut: "You dropped out of this auction.",
    cantAfford: (amount: string) => `You can't afford the next bid (${amount}).`,
    bid: (amount: string) => `Bid ${amount}`,
    dropOut: "Drop out",
    orMore: (amount: string) => `${amount} or more`,
    bidAmount: "Bid amount",
    sealedBids: "Sealed bids",
    droppedOut: "dropped out",
  },
  results: {
    youTied: "You tied for the win!",
    youWin: "You win!",
    othersWin: (names: string[]) => `${names.join(" and ")} ${names.length > 1 ? "tie" : "wins"}!`,
    description: (start: string) =>
      `Final money, after clue spending and the box auction. Gain / loss is against the starting ${start}.`,
    player: "Player",
    spentOnClues: "Spent on clues",
    clues: "Clues",
    finalMoney: "Final money",
    gainLoss: "Gain / loss",
    boxBadge: "box",
    newGame: "New game",
    boxTitle: "The mystery box",
    boxWorth: (p: { total: ReactNode; count: number; items: string; cash: string | null }): ReactNode => (
      <>
        Worth {p.total}: {p.count} items ({p.items}){p.cash ? ` and ${p.cash} cash` : ", no cash"}.
      </>
    ),
    boxPaid: (p: { name: string; amount: ReactNode; profit: boolean; diff: ReactNode }): ReactNode => (
      <>
        {p.name} paid {p.amount}, a {p.profit ? "profit" : "loss"} of {p.diff}.
      </>
    ),
    lossShared: (p: { percent: string; total: ReactNode; each: ReactNode }): ReactNode => (
      <>
        {p.percent} of the loss ({p.total}) was shared out: {p.each} to every other player.
      </>
    ),
    nobodyBought: "Nobody bought it.",
  },
  intel: {
    title: "What you know about the box",
    description: "Built from your clues only. Numbers match your clue list; hover one to highlight it.",
    noFacts: "No facts yet. Buy or win clues: answers appear here, and clues about a place are drawn on the box.",
    gridLabel: (w: number, h: number) => `Mystery box, ${w} by ${h} cells, with what your clues reveal`,
    regionItems: (n: number) => `${n} item${n === 1 ? "" : "s"}`,
    mostValue: (share: string) => `Most value · ${share}`,
    sizeUnknown: "size unknown: this is its top-left cell",
    occupiedCell: "occupied cell",
    emptyCell: "empty cell",
  },
  facts: {
    groups: {
      Value: "Value",
      Cash: "Cash",
      Items: "Items",
      Rarity: "Rarity",
      Categories: "Categories",
      Layout: "Layout",
    },
    items: "Items",
    largeItems: (minArea: number) => `Items of ${minArea}+ cells`,
    worthOver: (threshold: string) => `Items worth over ${threshold}`,
    average: "Average item value",
    topShare: (count: number) => `Top ${count} item${count === 1 ? "" : "s"}' share`,
    itemValue: "Item value",
    boxValue: "Box value",
    cashValue: "Cash value",
    cash: "Cash",
    yes: "Yes",
    none: "None",
    cashRatio: "Cash ratio",
    rarityItems: (r: string) => `${r} items`,
    rarityOrBetter: (r: string) => `${r} or better`,
    rarityValue: (r: string) => `${r} items' value`,
    noSuchItems: "No such items",
    itemCount: (n: string, count: number) => `${n} item${count === 1 ? "" : "s"}`,
    categoryItems: (c: string) => `${c} items`,
    categoryValue: (c: string) => `${c} value`,
    categoriesPresent: "Categories present",
    of: (a: string, b: string) => `${a} of ${b}`,
    spaceUsed: "Space used",
    cells: (n: string, percent: string) => `${n} cells (${percent})`,
    richestQuarter: "Most valuable quarter",
  },
  itemTooltip: {
    category: "Category",
    rarity: "Rarity",
    size: "Size",
    value: "Value",
    position: "Position",
    cell: (row: number, column: number) => `Row ${row}, column ${column}`,
    unknown: "Unknown",
    fromClues: "From your clues:",
  },
  stats: {
    title: "Box statistics",
    items: "Items",
    spaceUsed: "Space used",
    cells: (used: string, total: string, percent: number) => `${used} / ${total} cells (${percent}%)`,
    itemValue: "Item value",
    cash: "Cash",
    noCash: "None",
    total: "Total value",
    average: "Average item value",
    mostValuable: "Most valuable item",
    largest: "Largest item",
    byRarity: "By rarity",
    byCategory: "By category",
    rarity: "Rarity",
    category: "Category",
    count: "Items",
    value: "Value",
    share: "Share",
  },
  rules: {
    title: "How to play",
    show: "Show rules",
    hide: "Hide rules",
    sections: (p: RuleParams): RuleSection[] => [
      {
        title: "Goal",
        points: [
          `${p.minPlayers}–${p.maxPlayers} players each start with ${p.start}. The player with the most money at the end wins; equal amounts tie.`,
          "Money you spend on clues is gone, so only buy what helps you bid well on the box.",
        ],
      },
      {
        title: "The mystery box",
        points: [
          `A ${p.boxWidth}×${p.boxHeight} grid of hidden items. Each item covers 1×1 to 4×4 cells, has a category, a rarity (C < B < A < S < Z) and a value.`,
          `An item's value is a base value within its rarity's range (see "Item values by rarity"), multiplied by its category's bonus (see "Item catalog"). For example, a ×1.5 category makes its items worth 50% more.`,
          "The box may also hold cash: 1% to 40% of the total item value. The box's value is its items plus its cash.",
        ],
      },
      {
        title: `${p.rounds} clue rounds`,
        points: [
          `Personal purchase (${p.purchaseSec}s): you get ${p.offers} private clue offers and can buy ${p.purchaseLimit === 1 ? "one" : `up to ${p.purchaseLimit}`} of them. Buying finishes the phase for you.`,
          "Shared clue: every player gets the same clue for free.",
          "Clue auction: one clue is auctioned; only the winner sees its answer.",
          "Every phase has a timer and ends early once everyone is done.",
        ],
      },
      {
        title: "Auctions",
        points: [
          `Sealed bids (${p.clueSealedSec}s for clues, ${p.boxSealedSec}s for the box): everyone secretly bids, or passes with 0.`,
          "All sealed bids are revealed, then a live auction opens at the highest one; ties go to whoever bid first.",
          `Live auction: raise by at least ${p.minRaiseClue} (clues) or ${p.minRaiseBox} (the box). Each raise resets the countdown (${p.clueLiveSec}s / ${p.boxLiveSec}s). Dropping out is final.`,
          "When the countdown ends, the highest bidder wins and pays their bid. You can never bid more than you have.",
        ],
      },
      {
        title: "The final box auction",
        points: [
          "The winner pays their bid and receives the box's full value (items and cash).",
          `If the winner paid more than the box is worth, ${p.lossShare} of their loss is split equally among the other players.`,
          "Then the box is revealed and the final money decides the winner.",
        ],
      },
      {
        title: "What you can see",
        points: [
          "Clue answers are private: you only see the clues you bought, won or got shared. Others only see how many clues you have.",
          "Your box view draws every revealed place on the grid, and the estimate shows a likely value range for the box based on your clues.",
          "Balances are private until the end.",
        ],
      },
    ],
  },
  rarityReference: {
    title: "Item values by rarity",
    description: "An item's base value is within its rarity's range, then multiplied by its category's bonus (see \"Item catalog\").",
  },
  catalog: {
    title: "Item catalog",
    description: "The items each category can hold, and the category's value bonus: an item is worth its rarity value × the bonus.",
    showItems: "Show items",
    hideItems: "Hide items",
    itemCount: (n: number) => (n === 1 ? "1 item" : `${n} items`),
    multiplierHint: (x: string) => `Items in this category are worth ×${x} their rarity value`,
  },
  estimate: {
    title: "Your estimate of the box value",
    exact: "Your clues reveal the exact value.",
    typical: "A typical box. Clues about value will narrow this down.",
    basedOn: (n: number) => `Based on ${n} of your clue${n === 1 ? "" : "s"}. More clues narrow it down.`,
  },
};

export type Messages = typeof en;
