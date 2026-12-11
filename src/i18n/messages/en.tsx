// English UI text for the game screens. vi.tsx must provide the same keys (typed as Messages).
// Entries are strings, or functions for text with numbers or embedded elements (amounts are passed in
// already formatted, often as <Money> elements). Clue titles and answers are not here: see src/config/clues.json.
import type { ReactNode } from "react";
import type { BoxPart } from "@/shared/game-constants";

/** Box parts sold in the final auction (section 7.9): as a label, and inside a sentence. */
const PART_NAMES: Record<BoxPart, string> = {
  whole: "Whole box",
  top: "Top half",
  bottom: "Bottom half",
  left: "Left half",
  right: "Right half",
};
const PART_LOWER: Record<BoxPart, string> = {
  whole: "whole box",
  top: "top half",
  bottom: "bottom half",
  left: "left half",
  right: "right half",
};

/** Rule numbers the rules text is built from (see src/components/game/rules-card.tsx). Amounts come formatted. */
export interface RuleParams {
  minPlayers: number;
  maxPlayers: number;
  start: string;
  rounds: number;
  offers: number;
  buffOffers: number;
  purchaseLimit: number;
  /** The game's grid size; null outside a game. */
  boxSize: { width: number; height: number } | null;
  minRaiseClue: string;
  minRaiseBox: string;
  /** Live bids per player in the box auction (the sealed bid doesn't count). */
  boxBidLimit: number;
  clueBidLimit: number;
  lossShare: string;
  /** Share of the investment fund paid to the poorest player at the reveal ("50%"). */
  fundShare: string;
  /** Most money a player can play with in one game (GAME_STAKE_CAP). */
  stakeCap: string;
  /** The bank's fee on a won box auction: whole box and each half ("5%"). */
  boxFeeWhole: string;
  boxFeeHalf: string;
  /** Seconds. */
  purchaseSec: number;
  clueSealedSec: number;
  boxSealedSec: number;
  clueLiveSec: number;
  boxLiveSec: number;
  /** Calling the final auction: the first round it's allowed in, and the penalty per round ("10%"). */
  finalCallFirstRound: number;
  finalCallPenalties: { round: number; percent: string }[];
}

/** Penalty facts for the final call ("tranh đấu giá"). */
export interface FinalCallParams {
  name: string;
  you: boolean;
  round: number;
  percent: string;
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
  sound: {
    label: "Sound",
    effects: "Sound effects",
    hint: "Bids, timers and the box opening.",
    volume: "Volume",
  },
  theme: {
    label: "Theme",
    effects: "Effects",
    effectsHint: "Particles, animated backgrounds and themed cursors.",
    effectsReducedMotion: "Your system asks for reduced motion, so particles stay off.",
    names: {
      midnight: { name: "Midnight", tagline: "Indigo and gold, stars and meteors" },
      winter: { name: "Winter", tagline: "Ice crystals, snowfall and frost" },
      casino: { name: "Casino", tagline: "Green felt, gold and spotlights" },
      velvet: { name: "Velvet", tagline: "Burgundy, rose gold, falling petals" },
      abyss: { name: "Abyss", tagline: "Deep sea, light rays and bubbles" },
      ember: { name: "Ember", tagline: "Charcoal and rising embers" },
      moon: { name: "Moonlight", tagline: "A full moon, drifting feathers and blue petals" },
    },
  },
  home: {
    title: "Mystery Box Auction",
    description: (p: { min: number; max: number; money: string }) =>
      `${p.min}–${p.max} players. Gather clues, bid on the mystery box, finish with the most money.`,
    yourName: "Your name",
    namePlaceholder: "e.g. Alex",
    enterNameFirst: "Enter your name first",
    create: "Create a game",
    bots: "AI opponents",
    botsHint: (max: number) => `0 to ${max}. Each takes a seat and plays its own style.`,
    creating: "Creating…",
    joinWithCode: "Or join with a code",
    join: "Join",
    connecting: "Connecting to the server…",
    admin: "Admin →",
  },
  room: {
    joinTitle: (code: string) => `Join game ${code}`,
    cantJoin: (code: string) => `Can't join ${code}`,
    joining: "Joining…",
    connecting: "Connecting…",
    game: "Game",
    round: "Round",
    final: "Final",
    phase: "Phase",
    yourMoney: "Your money",
    inPlay: (p: { amount: ReactNode; reserve: ReactNode; cap: string }): ReactNode => (
      <>
        In play: {p.amount}. Set aside until the game ends: {p.reserve} (at most {p.cap} per game).
      </>
    ),
    reconnecting: "Reconnecting",
    leave: "Leave",
    /** Short labels of the side rail buttons. */
    tools: { rules: "Rules", catalog: "Catalog", collections: "Collections", values: "Values" },
  },
  stages: {
    lobby: "Lobby",
    personal_purchase: "Personal purchase",
    shared_reveal: "Shared clue reveal",
    clueAuction: "Clue auction",
    boxAuction: "Mystery box auction",
    steps: { sealed: "sealed bids", reveal: "bids revealed", live: "live", result: "result" },
    finished: "Game over",
    abandoned: "Game abandoned",
  },
  buffs: {
    mine: "Your buffs",  },
  players: {
    title: (n: number) => `Players (${n})`,
    connected: "Connected",
    disconnected: "Disconnected",
    youSuffix: " (you)",
    host: "Host",
    leading: "Leading",
    clueCount: (n: number) => `${n} clue${n === 1 ? "" : "s"}`,
    ready: "Ready",
    sittingOut: "Sitting out",
    cluesKnown: "Clues known",
    done: "Done",
  },
  abandoned: {
    title: "This game was abandoned",
    description: "Everyone left, or the server restarted.",
  },
  lobby: {
    linkCopied: "Invite link copied",
    copyFailed: "Copy failed: share the code instead",
    title: "Waiting for players",
    description: (p: { code: ReactNode; min: number; max: number }): ReactNode => <>Share the code {p.code} or the link below.</>,
    copy: "Copy",
    start: "Start the game",
    needMore: (n: number) => `Need ${n} more player${n === 1 ? "" : "s"}`,
    waitingForHost: "Waiting for the host to start the game…",
  },
  phase: {
    playersReady: (ready: number, total: number) => `${ready} of ${total} players ready`,
    waitingForOthers: "Waiting for others…",
    movingOn: "Everyone's done. Next phase soon…",
  },
  purchase: {
    title: (round: number) => `Round ${round}: buy a clue or a buff`,
    description: (limit: number) =>
      `Private offers: buy ${limit === 1 ? "one clue or one buff" : `up to ${limit}, clues and buffs together`}.`,
    noOffers: "No clues are left to offer you.",
    tabs: { clues: "Clues", buffs: "Buffs" },
    noBuffOffers: "No buffs to offer you.",
    buffNote: "A buff bends a rule in your favour, win or lose. Nobody else knows you bought it until the box is opened.",
    free: "Free",
    purchasesLeft: (left: number) => `${left} ${left === 1 ? "purchase" : "purchases"} left`,
    freeLeft: (left: number) => `next ${left === 1 ? "purchase is" : `${left} purchases are`} free`,
    paid: (amount: ReactNode): ReactNode => <>Paid {amount}</>,
    limitReached: "Limit reached",
    done: "I'm done buying",
  },
  reveal: {
    title: (round: number) => `Round ${round}: shared clue`,
    continue: "Continue",
  },
  auction: {
    clueTitle: (round: number) => `Round ${round}: clue auction`,
    boxTitle: "Final auction: the mystery box",
    clueLabel: "Up for auction",
    boxDescription: "The winner gets the box's total value.",
    boxPartTitle: (part: BoxPart, index: number, count: number) => `Final auction: ${PART_LOWER[part]} (${index}/${count})`,
    estimateWholeBox: "For the whole box.",
    earlierSale: (p: { part: BoxPart; name: ReactNode; amount: ReactNode }): ReactNode => (
      <>
        {PART_NAMES[p.part]}: {p.name} for {p.amount}.
      </>
    ),
    earlierUnsold: (part: BoxPart) => `${PART_NAMES[part]}: unsold.`,
    nobodyBidPart: (part: BoxPart) => `Nobody bid. The ${PART_LOWER[part]} goes unsold.`,
    result: (p: { name: ReactNode; you: boolean; amount: ReactNode }): ReactNode => (
      <>
        {p.name} {p.you ? "win" : "wins"} for {p.amount}.
      </>
    ),
    nobodyBid: (lot: "clue" | "box") =>
      `Nobody bid. ${lot === "clue" ? "The clue stays hidden." : "The box goes unsold."}`,
    sealedHelp: (kind: "clue" | "box"): string =>
      kind === "clue" ? "Secret opening bid. Passing takes you out of this auction." : "Secret opening bid. 0 = pass.",
    boxFee: (p: { percent: string; max: ReactNode }): ReactNode => (
      <>
        The winner also pays the bank a {p.percent} fee on their bid. Your highest bid: {p.max}.
      </>
    ),
    placeSealed: "Place sealed bid",
    changeBid: "Change bid",
    pass: "Pass",
    yourSealedBid: "Your sealed bid:",
    passed: "pass",
    currentPrice: "Current price",
    highestBidder: "Highest bidder",
    noBids: "No bids yet",
    youLead: "You're the highest bidder.",
    youDroppedOut: "You dropped out of this auction.",
    yourBidsLeft: "Your bids left",
    bidsLeft: (left: number) => (left === 0 ? "no bids left" : `${left} ${left === 1 ? "bid" : "bids"} left`),
    outOfBids: (limit: number) => `You have used all ${limit} of your bids. Wait for the result.`,
    cantAfford: (amount: string) => `You can't afford the next bid (${amount}).`,
    bid: (amount: string) => `Bid ${amount}`,
    dropOut: "Drop out",
    orMore: (amount: string) => `${amount} or more`,
    bidAmount: "Bid amount",
    sealedBids: "Sealed bids",
    droppedOut: "dropped out",
    bidHistory: "Bid history",
    historyCount: (raises: number) => `${raises} ${raises === 1 ? "raise" : "raises"}`,
    historyOpen: "opens at",
    historyRaise: "raises to",
    historyPass: "drops out",
  },
  results: {
    youTied: "You tied for the win!",
    youWin: "You win!",
    othersWin: (names: string[]) => `${names.join(" and ")} ${names.length > 1 ? "tie" : "wins"}!`,
    player: "Player",
    spentOnClues: "Spent",
    clues: "Clues",
    finalMoney: "Final money",
    gainLoss: "Gain / loss",
    boxBadge: "box",
    partName: (part: BoxPart) => PART_NAMES[part],
    partBadge: (part: BoxPart) => (part === "whole" ? "box" : PART_LOWER[part]),
    fundBadge: "fund",
    flow: {
      clues: "Clues",
      buffs: "Buffs",
      boxBids: "Box bids",
      boxFees: "Bank fees",
      boxValue: "Box value",
      lossShares: "Loss shares",
      buffBonus: "Buff payouts",
      collectionBonus: "Collection bonus",
      finalCallPenalty: "Final call penalty",
      investmentFund: "Investment fund",
    },
    moneyIn: "Money in",
    moneyOut: "Money out",
    nothingMoved: "Nothing",
    net: "Gain / loss this game",
    roi: "Return on spending",
    breakdownToggle: (name: string) => `Money breakdown for ${name}`,
    breakdownHint: "Click a player to see where their money went.",
    counts: (p: { clues: number; buffs: number }) =>
      `${p.clues} clue${p.clues === 1 ? "" : "s"}, ${p.buffs} buff${p.buffs === 1 ? "" : "s"}`,
    record: (p: { games: number; wins: number }) =>
      `In this room: ${p.games} game${p.games === 1 ? "" : "s"}, ${p.wins} win${p.wins === 1 ? "" : "s"}`,
    roomRanking: "Room ranking",
    roomRankingHint: "Money carries over between games: everyone who has played here, richest first.",
    games: "Games",
    wins: "Wins",
    totalProfit: "Total gain / loss",
    bestGame: "Best game",
    worstGame: "Worst game",
    money: "Money",
    satOut: "sat out",
    investmentFund: (p: { total: ReactNode; percent: string; payout: ReactNode; names: string[] }): ReactNode => (
      <>
        Investment fund: {p.total} was paid for clues and buffs. Its {p.percent} share, {p.payout}, goes to{" "}
        {p.names.join(" and ")}
        {p.names.length > 1 ? ", split evenly: the poorest players" : ": the poorest player"} who won no part of the box.
      </>
    ),
    investmentFundKept: (p: { total: ReactNode }): ReactNode => (
      <>
        Investment fund: {p.total} was paid for clues and buffs. Everyone won a part of the box, so the whole fund goes
        to the bank.
      </>
    ),
    saleWorth: (p: { part: BoxPart; worth: ReactNode }): ReactNode => (
      <>
        {PART_NAMES[p.part]}, worth {p.worth}:
      </>
    ),
    partUnsold: (part: BoxPart) => `${PART_NAMES[part]}: nobody bought it.`,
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
    feePaid: (amount: ReactNode): ReactNode => <>Bank fee: {amount}.</>,
    lossShared: (p: { percent: string; total: ReactNode; each: ReactNode }): ReactNode => (
      <>
        {p.percent} of the loss ({p.total}) was shared out: {p.each} to every other player.
      </>
    ),
    revealing: (count: number, total: number) => `Opening the box: ${count} / ${total} items`,
    revealDone: (total: number) => `All ${total} items revealed`,
    revealSkip: "Reveal all",
    nobodyBought: "Nobody bought it.",
    buffsTitle: "Buffs",
    buffsNone: "Nobody bought a buff.",
    buffApplying: (title: string) => `Buff: ${title}`,
    buffAdded: (amount: ReactNode): ReactNode => <>Added {amount}</>,
    buffNoTarget: "No effect this game",
    buffSaved: (amount: ReactNode): ReactNode => <>Saved {amount}</>,
    buffUsed: "Used",
    buffWasted: "No effect: didn't win the box or a half of it",
    buffBonus: (p: { name: string; amount: ReactNode }): ReactNode => (
      <>
        {p.name}&apos;s buffs added {p.amount}.
      </>
    ),
    collectionBonus: (p: { name: string; amount: ReactNode }): ReactNode => (
      <>
        Collection bonus for {p.name}: {p.amount}.
      </>
    ),
    collectionApplying: (p: { name: string; percent: string }) => `Collection: ${p.name} +${p.percent}`,
    collectionsTitle: "Collection bonus",
    collectionsNone: "No item in this box belongs to a collection.",
    collectionHit: (p: { unique: number; percent: string }) =>
      `${p.unique} different item${p.unique === 1 ? "" : "s"} · +${p.percent}`,
    collectionPartUnsold: "Not sold: no bonus",
    collectionShort: (p: { unique: number; min: number }) => `${p.unique} of the ${p.min} different items needed: no bonus`,
    finalCallPenalty: (p: FinalCallParams & { amount: ReactNode }): ReactNode => (
      <>
        {p.name} called the final auction (round {p.round}, {p.percent}): {p.amount}.
      </>
    ),
  },
  nextGame: {
    title: "Play again",
    description: "Same room. Everyone keeps their money.",
    readyCount: (ready: number, total: number) => `${ready} of ${total} players ready`,
    ready: "I'm ready",
    notReady: "Not ready",
    start: "Start the next game",
    waitingFor: (n: number) => `Waiting for ${n} player${n === 1 ? "" : "s"}`,
    waitingForHost: "Waiting for the host to start…",
    outOfMoney: "You're out of money, so you can't play the next game.",
  },
  sittingOut: {
    title: "You're sitting this game out",
    description: "You'll be able to join the next game when this one ends.",
  },
  finalCall: {
    title: "Call the final auction",
    button: "Call the final auction",
    notYet: (round: number) => `The final auction can be called from round ${round}.`,
    confirmTitle: "Call the final auction now?",
    confirmBody: (percent: string) => `You'll pay ${percent} of the box's value at the reveal. This can't be undone.`,
    confirm: "Call it",
    cancel: "Cancel",
    calledTitle: "The final auction has been called",
    called: (p: FinalCallParams) =>
      `${p.name} called it in round ${p.round}. Box auction after this phase (${p.percent} penalty).`,
    calledInFinal: (p: FinalCallParams) => `${p.name} called it in round ${p.round} (${p.percent} penalty).`,
  },
  intel: {
    title: "What you know about the box",
    noFacts: "No facts yet. Buy or win clues.",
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
      Collections: "Collections",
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
    collectionItems: (c: string, min: string) => `${c}: different items (needs ${min})`,
  },
  itemTooltip: {
    category: "Category",
    rarity: "Rarity",
    size: "Size",
    value: "Value",
    position: "Position",
    cell: (row: number, column: number) => `Row ${row}, column ${column}`,
    unknown: "Unknown",
    estimated: "estimate",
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
          `${p.minPlayers}–${p.maxPlayers} players, ${p.start} each. Most money at the end wins.`,
          "Play again in the same room and everyone keeps their money. Players with no money left sit out.",
          `You play each game with at most ${p.stakeCap}. Money above that is set aside until the game ends: it can't buy clues or buffs, or bid.`,
        ],
      },
      {
        title: "The mystery box",
        points: [
          `${p.boxSize ? `A ${p.boxSize.width}×${p.boxSize.height}` : "A"} grid of hidden items (1×1 to 4×4), each with a category, a rarity (C < B < A < S < Z) and a value.`,
          "Item value = rarity value × category bonus. The box may also hold cash (1–40% of the item value).",
          "Items can belong to collections, each with its own bonus per item and minimum number of items (see Collections). When the box (or a half) is opened, a collection with at least its minimum of different items in it pays a bonus: that many items × its bonus per item (at 1% per item, 3 different items = 3%). The winner gets that share of the collection's items' value on top. An item in several collections counts only its highest bonus.",
        ],
      },
      {
        title: `${p.rounds} clue rounds`,
        points: [
          `Personal purchase (${p.purchaseSec}s): ${p.offers} private clue offers and ${p.buffOffers} buffs, buy ${p.purchaseLimit === 1 ? "one of them" : `up to ${p.purchaseLimit}`}.`,
          "A buff bends a rule for you, win or lose: no penalty or fee, a share of the box, bigger loss shares, free or extra purchases… It's secret until the box is opened.",
          "Shared clue: free for everyone.",
          "Clue auction: only the winner sees the answer.",
          `From round ${p.finalCallFirstRound}, anyone can call the final auction early. Penalty at the reveal: ${p.finalCallPenalties.map((x) => `${x.percent} (round ${x.round})`).join(", ")} of the box's value.`,
        ],
      },
      {
        title: "Auctions",
        points: [
          "Sealed bids first (0 = pass), then a live auction from the highest one.",
          "In a clue auction, passing the sealed bid takes you out: you can't bid in the live auction.",
          `In a clue auction's live step, each player can bid at most ${p.clueBidLimit} times (the sealed bid doesn't count).`,
          `Raise by at least ${p.minRaiseClue} (clue) or ${p.minRaiseBox} (box). Each raise resets the timer.`,
          "The highest bidder wins and pays. You can't bid more than you have.",
        ],
      },
      {
        title: "The final box auction",
        points: [
          `In the live step, each player can bid at most ${p.boxBidLimit} times (the sealed bid doesn't count).`,
          "The box is cut in half (across or down, at random) and each half is auctioned in turn. If someone called the final auction, the whole box is sold at once.",
          "An item the cut goes through is worth value ÷ (width + height) × its rows or columns in that half. Cash is split evenly.",
          `The winner pays the bank a fee on top of their bid: ${p.boxFeeHalf} for a half, ${p.boxFeeWhole} for the whole box. Your bid plus the fee must fit in your money.`,
          `Each winner gets their half's value when the box opens, after the last auction. If they overpaid, ${p.lossShare} of the loss (without the fee) goes to the other players.`,
          `Everything paid for clues and buffs (clue auctions included) goes into an investment fund. When the box opens, ${p.fundShare} of it goes to the poorest player who won no part of the box.`,
        ],
      },
      {
        title: "What you can see",
        points: ["Clue answers and balances are private."],
      },
    ],
  },
  rarityReference: {
    title: "Item values by rarity",
  },
  catalog: {
    title: "Item catalog",
    showItems: "Show items",
    hideItems: "Hide items",
    itemCount: (n: number) => (n === 1 ? "1 item" : `${n} items`),
    searchPlaceholder: "Search items or categories",
    clearSearch: "Clear search",
    noMatches: (q: string) => `No items match "${q}".`,
    multiplierHint: (x: string) => `Items in this category are worth ×${x} their rarity value`,
    raritiesHint: (list: string) => `Only comes in these rarities: ${list}`,
    fixedPriceHint: "Fixed price: always worth exactly this, whatever its rarity (no category multiplier)",
  },
  collections: {
    title: "Collections",
    intro:
      "A collection pays when the box (or the half you win) holds at least its minimum of different items of it: each different item adds the collection's bonus per item to its bonus, paid on its items' value when the box opens. An item in several collections gets only the highest bonus.",
    perItem: (percent: string) => `+${percent} per item`,
    minItems: (min: number) => `from ${min} different items`,
    empty: "There are no collections in this game.",
    itemCount: (n: number) => (n === 1 ? "1 item" : `${n} items`),
    maxBonus: (percent: string) => `up to +${percent}`,
    searchPlaceholder: "Search collections or items",
    noMatches: (q: string) => `Nothing matches "${q}".`,
    alsoIn: (names: string) => `Also in: ${names}`,
  },
  revealedCollections: {
    title: "Collections in what you know",
    none: "None of the items your clues name is in a collection yet.",
    progress: (found: number, min: number) => `${found}/${min}`,
    pays: (percent: string) => `pays +${percent}`,
    needMore: (n: number) => `${n} more to pay`,  },
  estimate: {
    title: "Your estimate of the box value",
    exact: "Exact value.",
    typical: "A typical box.",
  },
};

export type Messages = typeof en;
