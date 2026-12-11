# Mystery Box Auction Game

## 1. Overview

A multiplayer auction game in which players compete to acquire a mystery box containing hidden items and potentially cash. Before the final auction, players gather information through personal clue purchases, shared clues, and competitive clue auctions.

The core gameplay revolves around acquiring information, estimating the value of hidden contents, and deciding how much to bid for the mystery box.

## 2. Core Gameplay Loop

Each game consists of four clue rounds followed by one final mystery box auction.

```mermaid
flowchart TD
    A[Game Start] --> B[Clue Round 1]
    B --> C[Clue Round 2]
    C --> D[Clue Round 3]
    D --> E[Clue Round 4]
    E --> F[Final Mystery Box Auction]
    F --> G[Reveal Mystery Box]
    G --> H[Game End]
```

### 2.1. Clue Rounds

Each of the four clue rounds contains three consecutive phases:

| Phase | Name | Description |
| --- | --- | --- |
| 1 | Personal Clue Purchase | Players can purchase clues about the mystery box for their own use. |
| 2 | Shared Clue Reveal | A shared clue is revealed to all players. |
| 3 | Clue Auction | Players compete against each other by bidding for clues. |

The same three-phase structure is repeated in all four clue rounds, resulting in a total of 12 clue phases before the final auction.

### 2.2. Final Mystery Box Auction

After all four clue rounds are completed, all players enter the final auction. Players use the information they have gathered to estimate the value of the mystery box and submit bids to acquire it. The box is sold in two halves, one auction each, unless someone called the final auction early, in which case it is sold whole (section 7.9).

After the last auction concludes, the contents of the mystery box are revealed, once.

## 3. Mystery Box

Each mystery box is represented by a two-dimensional grid.

| Property | Value |
| --- | --- |
| Width | 16 cells by default; admins set it from 8 to 24 |
| Height | 16 cells by default; admins set it from 8 to 24 |
| Total capacity | Width × height (256 cells by default) |
| Contents | Items and optional cash |

The size is a global admin setting (`/admin/box-size`). A game's box keeps the size it was generated with, so changing the setting only affects new games.

## 4. Item System

The item catalog defines what an item is: its name, category and picture, plus two optional limits an admin can set: the rarities it may have and a fixed price. Otherwise its size, rarity and monetary value are not fixed. They are generated each time the item is placed in a mystery box, so the same catalog item can appear with a different size, rarity and value in different boxes.

| Attribute | Source |
| --- | --- |
| Name, category, picture | Item catalog |
| Allowed rarities, fixed price | Item catalog (optional; every rarity and no fixed price by default) |
| Rarity | Generated per placement, using the configured rarity rates, among the item's allowed rarities |
| Size | Generated per placement |
| Value | The item's fixed price, if it has one; otherwise generated per placement: within the configured value range for its rarity, times its category's value multiplier |

### 4.1. Item Size

Each placed item has a rectangular size of `n × m`, where both dimensions are integers between 1 and 4, inclusive.

- Minimum size: `1 × 1` (1 cell).
- Maximum size: `4 × 4` (16 cells).
- Occupied area: `n × m` cells.

### 4.2. Item Rarity

There are five rarity tiers, listed from lowest to highest. Each tier has a configurable rate: the chance that a placed item gets that rarity.

| Tier | Rarity |
| --- | --- |
| C | Lowest |
| B | |
| A | |
| S | |
| Z | Highest |

**Allowed rarities per item** (decided with the project owner): an admin can limit an item to some rarities (at least one). Generation draws the rarity first, by the rates, and then the category and item among those that allow that rarity: a category has an equal chance among the categories with an item allowing the drawn rarity, and an item an equal chance among those items in it. So the rarity rates still hold as long as every rarity has at least one item that allows it; a rarity no enabled item allows is never drawn, and the other rarities share its weight. Players see an item's allowed rarities in the in-game catalog (they're public, like multipliers).

### 4.3. Item Categories

Each catalog item belongs to one category. Categories are managed by admins: each has a name, an optional icon (also shown for its items that have no picture) and a **value multiplier**. When an item is drawn for a box, every category that has at least one item has an equal chance of being chosen.

The value multiplier (×0.1 to ×5, default ×1) scales the value of every item in the category (section 4.4). It is public: players see each category's multiplier and its items in the in-game item catalog. This makes clues that name a category useful for valuing the box.

The starting categories (from the sample seed) and their multipliers are:

| Category | Multiplier |
| --- | --- |
| Jewelry | ×1.5 |
| Electronics | ×1.2 |
| Household Goods | ×0.9 |
| Food | ×0.6 |

These multipliers are placeholders for balancing.

### 4.4. Item Value

Each placed item has a monetary value that contributes to the total value of the mystery box. A base value is drawn uniformly from a configurable value range (minimum and maximum) for the item's rarity, then multiplied by the category's value multiplier and rounded to a whole number. For example, a base value of 1,000 in a ×1.5 category gives 1,500. The value stored for a placement is the final value, so later multiplier changes don't affect past boxes.

**Fixed price** (decided with the project owner): an admin can give a catalog item a fixed price (a whole number ≥ 0). Every placement of that item is then worth exactly that price, whatever rarity it gets, and the category multiplier doesn't apply. The price is public: players see it in the in-game catalog. The players' value estimate widens each rarity's range so it still covers fixed-price items that may get that rarity (`widenValueRanges` in `src/shared/estimate.ts`), which keeps the guaranteed range guaranteed; the rarity reference card still shows the configured ranges. Item buffs (section 7.8) ignore both limits: an upgrade can lift an item out of its allowed rarities, and change a fixed price. No item buff is currently in the buff config.

### 4.5. Clues

Clues are facts about a specific mystery box, worked out from its contents when they are drawn.

- **Where clues are defined:** in a configuration file (`src/config/clues.json`), not in the admin UI.
  - Each clue's title and answer wording are written in English and Vietnamese. Every player sees clues in their own language, even within one game.
  - Each clue says what it asks (its title), how its answer is worded, its price and how likely it is to be drawn.
  - Clues carry no strength or quality rating: judging how useful a clue is, is part of the game for the player.
  - Any clue can appear in any phase of any round.
  - The price is what a player pays to buy the clue in the personal purchase phase.
- **Clue kinds:** each clue uses a kind, which is game code. The kinds:

  | Kind | What it tells |
  | --- | --- |
  | Counts | Items in total, per rarity, at or above a rarity, per category, large items, or items above a value |
  | Space | How many cells are filled |
  | Cash | Whether there is cash, a band for its ratio, or a range for its amount |
  | Total value | A range around the items' or the whole box's value |
  | Rarity and category value | The total value of one rarity or one category |
  | Averages and shares | The average item value, or the share of the value held by the top items |
  | Item reveal | Chosen attributes of one item (random, most or least valuable, largest, smallest) |
  | Categories | The category with the most items or value, how many categories are present, or which of two categories has more |
  | Region | The items in a random area of the grid, or the quarter of the grid holding the most value |
  | Box mapping | Several items at once with their positions: the most valuable, largest, smallest or least valuable, random ones, or those of a rarity, category or collection |
  | Collections | How many different items of one collection the box holds (and its minimum), the collection with the most different items, or which collections reach their minimum in the whole box (section 7.12) |
  | Area scan | Every item touching a random area, with its full outline and optionally its name, rarity or value |
  | Line scan | Which cells of a random row or column are occupied |

- **Clues on the box:** any answer that gives a position is drawn on the player's own view of the box. An item appears as its outline, with whatever the clue revealed about it. A scanned area appears as its outline, and a scanned line as occupied and empty cells (see 7.5).
- **Drawing clues:** clues are drawn at random, weighted by each clue's weight. Every clue can be offered for every box, so being offered a clue reveals nothing by itself. When a clue finds nothing, it says so: for example, "reveal a Z-rarity item" in a box without one answers "There is no Z-rarity item in the box." The exceptions: a clue about a named category that no longer exists in the catalog is not offered, and collection clues are not offered in a game without collections (the same for every box of that game, so this reveals nothing either).
  - **Personal purchase:** each player gets their own offers. A player is never offered the same clue twice, but two players can be offered the same clue.
  - **Shared reveal and clue auction:** the same for everyone. Each of these clues is drawn at most once per game, and once public it is no longer offered for purchase.
- **Clues per phase:** 3 offered to each player for personal purchase, 1 shared reveal and 1 auctioned. These are placeholders.
- **Still undecided:** whether the clue price is used in auctions (for example as the opening bid), the number of players, and the starting balance.

## 5. Cash System

A mystery box may or may not contain cash in addition to its items.

If cash is present, its value ranges from 1% to 40% of the combined value of all items in the box.

```text
TotalItemValue = Sum of all item values
CashValue = TotalItemValue × CashRatio
TotalBoxValue = TotalItemValue + CashValue
```

The cash ratio follows these rules:

- Without cash: `CashRatio = 0`.
- With cash: `0.01 <= CashRatio <= 0.40`.

### Example

If the combined value of all items is 50,000 and the cash ratio is 20%:

| Component | Value |
| --- | ---: |
| Total item value | 50,000 |
| Cash value | 10,000 |
| Total mystery box value | 60,000 |

## 6. Core Project Scope

The project is centered on the following gameplay systems:

- Multiplayer game sessions.
- Mystery box generation and grid representation.
- Item sizes, rarities, categories, and values.
- Optional cash generation.
- Four clue rounds with three phases each.
- Personal clue purchases.
- Shared clue reveals.
- Competitive clue auctions.
- Final mystery box auction and content reveal.

This document defines the core game concept. Section 7 records the gameplay rules decided since; balancing parameters are still placeholders.

## 7. Gameplay Rules

These rules were decided with the project owner and are implemented in `src/server/game/room.ts`.

### 7.1. Players and Money

- A game has 1 to 16 players (a single player can play alone). Players create a game, then share its 5-character room code or invite link.
- Every player starts with 1,000,000. In later games in the same room, players keep their money (section 7.7).
- **Stake cap:** a player plays each game with at most 1,500,000 (1.5× the starting money; `GAME_STAKE_CAP`, a placeholder). When a game starts, anything above it is set aside: it stays part of the player's money (and of their final money), but can't pay for clues, buffs or bids until the game ends. Money won during the game (loss shares, the box's value) isn't capped. Decided with the project owner so that a player who got rich in earlier games can't simply outbid everyone. Only the player sees their own amount in play and set aside (balances are private).
- The host (the player who created the room) starts the game.

### 7.2. Phases and Timing

Every phase has a time limit, and ends early once every connected player has finished it.

| Phase | Time limit | Ends early when |
| --- | --- | --- |
| Personal purchase (clues or buffs) | 45 s | 5 s after every player clicked "done" (time to read the clues just bought) |
| Shared clue reveal | 12 s | Every player clicked "continue" |
| Clue auction, sealed bids | 25 s | Every player bid or passed |
| Box auction, sealed bids | 45 s | Every player bid or passed |
| Bid reveal | 6 s | Never |
| Live auction countdown (clue / box) | 10 s / 15 s, reset by every bid | Nobody but the leader can still bid |
| Auction result | 6 s, or 11 s for a clue auction with a winner (the winner sees the clue's answer) | Never |

Personal purchase: every player gets their own 3 clue offers and 2 buff offers (section 7.8), and can buy one of them per round, a clue or a buff, if they can afford it (`PERSONAL_PURCHASE_LIMIT`). Buying it finishes the phase for that player, as if they had clicked "done".

### 7.3. Auctions

The clue auction in each round and the final mystery box auction work the same way:

1. **Sealed bids:** every player secretly submits an opening bid, or passes (bids 0). A bid can be changed until the step ends. In a clue auction a pass is final: a player whose sealed bid is a pass when the step ends is out of the live auction, as if they had dropped out. In the box auction a sealed pass only skips the opening bid; the player can still bid live.
2. **Reveal:** all sealed bids are shown to everyone.
3. **Live auction:** it opens at the highest sealed bid, with that player leading. Ties go to whoever bid first. Players raise by at least 100 (clue) or 1,000 (box), and every raise resets the countdown. A player can drop out, and can't bid again after dropping out. Each player may bid at most 10 times in a clue auction's live step and 3 times in the final (box) auction's (`LIVE_BID_LIMIT`); the sealed opening bid doesn't count. A player out of bids can't raise again, so they count as done for the early finish.
4. **Result:** when the countdown ends, the leader wins and pays their last bid. If nobody bid, the lot goes unsold.

Nobody can bid more than the money they have in play (section 7.1). In a box auction, the bid plus the bank's fee on it (section 7.4) must fit: the highest bid allowed is the largest one whose price and fee together are within the player's money in play.

### 7.4. Winning

The box winner pays their bid and receives the box's total value (items plus cash). When the box is sold in halves (section 7.9), each half is its own sale: its winner receives the half's value, and everything below applies to each half separately, against that half's value. Winners pay their bid when their auction ends, but receive the value only at the reveal.

**Bank fee:** a box auction's winner also pays the bank a fee on their winning bid, rounded down: 5% when the whole box is sold, 2.5% for each half (`BOX_FEE_BP`). It's charged with the price when the auction ends (a `box_fee` transaction) and goes to nobody. The fee isn't part of the loss below: the loss is the bid minus the value. Decided with the project owner to make winning by brute force costlier.

If the winner paid more than the box is worth, 75% of that loss (`BOX_LOSS_SHARE_BP`) is split equally among the other players, rounded down per player. The rest stays with the bank. The winner's own loss doesn't change: the shared money comes out of what they paid. Example: 4 players, Alice pays 60,000 for a box worth 40,000. She loses 20,000, and Bob, Carol and Dan each get 5,000. At the end, the player with the most money wins. Clue spending counts against you, and players with the same amount tie.

### 7.5. Information

- Each player sees only the answers to clues they know: ones they bought, shared ones, and ones they won at auction.
- Everyone can see how many clues each player knows, but not which clues they are.
- Balances are private.
- During play, each player sees their own view of the box. The grid (the box's size) starts empty, so its layout, item count and sizes are never given away for free. Clues that name a place are drawn on it: a revealed item (its full footprint when the size is known, otherwise a pin on its top-left cell), a scanned region with its item count, and the most valuable quarter. Next to the grid, a fact sheet groups every other answer (value, cash, items, rarity, categories, layout). Value ranges for the same total are intersected.
- Each player also sees an **estimated box value**, "min – max", computed from their own clues.
  - **Likely range (the only one shown):** the clue facts, narrowed by what boxes generated with the game's settings usually hold (item count, rarity mix, items per category, item value). The server simulates these typical ranges at game start from public settings, not from the game's box. The real value falls inside it about 93% of the time with the default settings.
  - **Guaranteed range (not shown):** uses only clue facts and the rules, so the real value is always inside it. It is very wide early in the game, so players don't see it; it serves as the hard limits behind the likely range and is checked by `clues:check`.
  - **Categories:** clues about categories count too. The estimate uses each category's value multiplier together with what the clues say about how many items it holds (exact counts, the top category, every category being present) and any category totals that are known exactly.
  - **Where it appears:** on the box view, and on the final box auction panel.
- Buffs are private: nobody else sees that a player bought one, or which (section 7.8).
- After the reveal, everyone sees the full box, every player's final money, what they spent on clues and buffs, and every buff bought.

### 7.6. Calling the Final Auction ("tranh đấu giá")

- From round 2 on, any player may call the final auction, once per game (the first call counts; later presses are refused).
- The phase in progress finishes normally (its timer, or everyone done). The final mystery box auction then replaces the rest of the clue rounds. Example: called during 3.1 (personal purchase of round 3), every player goes to the box auction where 3.2 would have been.
- It can't be called during the clue auction of the last round (4.3), since the box auction comes next anyway.
- Everyone sees who called it, in which round, and the penalty share.
- The box is then sold whole in one auction, instead of in two halves (section 7.9).
- The caller pays a penalty to the bank: a share of the box's total value (items plus cash), by the round it was called in. Round 2: 10%, round 3: 15%, round 4: 20% (`FINAL_CALL_PENALTY_BP`).
- The penalty is charged at the reveal, not when the call is made, so the caller's balance never gives the box's value away. Their bidding limit in the box auction is their balance before the penalty, and their final money can go below zero.

### 7.7. Playing Again in the Same Room

- When a game ends, the room stays open. The host can start another game there, and everyone keeps their money: each player starts the next game with what they ended the last one with.
- Before it starts, every player who will play must click "ready". The host's start counts as the host's own ready.
- Who plays the next game: players who are connected and have more than 0 money. Players who are offline, or at 0 or below, sit it out. They stay in the room and see the game's phase, but can't act. An offline player keeps their money and can play a later game if they're back in time.
- Between games, new players can join with the starting 1,000,000, and players can leave. Leaving between games gives up the player's seat and money.
- Winning is judged as before: the most money at the end of a game. The results show each player's gain or loss against what they had at the start of that game.
- Each game is its own record in the database (a room code can have several games), with its own seats and an `initial_balance` transaction for the money each player brought in.

### 7.8. Buffs

- In the personal purchase phase of every round (x.1), each player also gets their own buff offers (`BUFF_OFFER_COUNT`, 2), drawn from `src/config/buffs.json`. The panel has a Clues tab and a Buffs tab. A buff takes the place of a clue: the round's one purchase is a clue or a buff (`PERSONAL_PURCHASE_LIMIT`), unless a buff gives extra purchases.
- Buffs are secret until the reveal: other players don't see that a buff was bought, or which. Nothing a buff changes during play shows in another player's view (a waived fee only changes the buyer's own bidding limit).
- The results list every buff bought, by whom, and what each one did: the money it paid or saved, or that it was used.
- Prices, percentages and the offer count are placeholders. `bun run buffs:check` validates the file and reports what the buffs it can simulate add on average.

**Rule buffs** (decided with the project owner, replacing the item buffs below in the offered set, to make buying a buff pay off whether or not the buyer wins the box). Each one bends a rule for its buyer only, whatever happens at the final auction:

| Kind | Effect | When |
|---|---|---|
| `waive_final_penalty` | If the buyer calls the final auction, they pay no penalty (section 7.6). | At the reveal |
| `loss_share_boost` | Every loss share the buyer receives from another player's box (section 7.4) is raised by `percent` (100 = doubled). The bank pays the extra. | At the reveal |
| `box_value_share` | The buyer gets `percent` of the whole box's value (items plus cash, without item buffs), paid by the bank. | At the reveal |
| `free_purchases` | The buyer's next `count` personal purchases (clues or buffs) cost nothing. A free purchase buff never pays for itself. | When buying |
| `extra_purchases` | The buyer may make `count` more personal purchases beyond a phase's limit, in the same phase or a later one. | When buying |
| `waive_box_fee` | The buyer pays no bank fee (section 7.4) on box auctions they win, so they can also bid all their spendable money. More than one changes nothing. | During the box auction |
| `loss_insurance` | On box parts the buyer wins at a loss (price above the part's value plus its item buff bonus), the bank pays back `percent` of the loss. The loss shared with the other players doesn't change. | At the reveal |
| `clue_cashback` | The buyer gets back `percent` of what they spent on clues this game (personal purchases and clue auctions). | At the reveal |
| `commission` | The buyer gets `percent` of what other players paid for the box parts they won (price only, not the fee). | At the reveal |
| `final_penalty_share` | If another player calls the final auction, the buyer gets `percent` of the penalty that player actually pays (nothing if theirs was waived). The bank pays it. | At the reveal |
| `win_rebate` | The bank pays back `percent` of the price of every box part the buyer wins, profit or loss. | At the reveal |
| `consolation` | If the buyer wins no box part, they get `percent` of the whole box's value. | At the reveal |
| `profit_boost` | On box parts the buyer wins at a profit (value plus item buff bonus above the price), the bank adds `percent` of that profit. | At the reveal |
| `collection_boost` | The collection bonus (section 7.12) of the box parts the buyer wins is raised by `percent` (100 = doubled), paid by the bank. It works on the bonus by the normal rules, not on what `collection_min_reduce` adds. | At the reveal |
| `collection_min_reduce` | On the box parts the buyer wins, every collection needs `count` fewer different items to pay (never fewer than 1). The bank pays the extra collection bonus that brings; stacked ones lower the minimums together. | At the reveal |
| `collection_share` | The buyer gets `percent` of the collection bonus other players get for the box parts they win, paid by the bank. | At the reveal |

Stacked buffs of the same kind add up, but insurance never pays back more than the loss, and cashback never more than the clue spending. Money a rule buff pays is a `buff_bonus` transaction. It isn't part of a box part's value, so it doesn't change the loss share or the final call penalty.

**Item buffs** (`upgrade_rarity`, `boost_value`; still supported by the code, not in the current `buffs.json`). These change items of the opened box and only count for a buyer who wins the final box auction, or one of its halves (section 7.9); otherwise they do nothing and their price is lost.
- **When it applies:** at the reveal, once the box is open, the winner's item buffs change it one at a time, in the order they were bought. A later buff sees the earlier ones' changes; for example, an upgraded item can then be the most valuable one. Random choices (which item, which category) are made at the reveal, seeded from the box.
- **What the winner gets:** the extra value of the changed items, paid to the winner as a bonus (`buff_bonus` transaction) on top of the box's value. The box's own value doesn't change for anything else: the loss shared with the other players (section 7.4) and the final call penalty (section 7.6) use the value without buffs. Buffs only touch items; the cash stays as it was.
- **Kinds:**
  - *Upgrade:* random items go up one rarity (Z items can't, so they're never picked). The value keeps its relative place in the new rarity's value range: the middle of B becomes the middle of A. It never goes down.
  - *Value boost:* items chosen by a rule (most valuable, largest, random within a value range, a whole rarity or a random category, every item) are worth a percentage more; +100% doubles.
- If no item qualifies (for example, no item worth 2,000 to 10,000), the buff does nothing.
- **With halves** (section 7.9): a winner's buffs pick only from the items in the half or halves they won. An item the cut goes through is in both halves, so it can get the buffs of both halves' winners. The buffs are applied first, winners in the order the halves were sold, and then the cut formula splits the buffed value. Each half's winner is paid what the buffs added to their half's value. A buff on a cut item can therefore also raise the other half's value, which pays that half's winner.
- Buffs don't change the estimated box value (section 7.5): it stays an estimate of the box itself, from clues only.

### 7.9. Selling the Box in Halves

Decided with the project owner. Implemented in `src/shared/box-split.ts` (the rules) and `src/server/game/room.ts` (the auctions and the reveal).

- **When:** every final auction, unless someone called it early (section 7.6). A called final auction sells the whole box in one auction, as before.
- **The cut:** horizontal (top and bottom halves) or vertical (left and right halves), at random, seeded from the box. Players learn which when the final auction starts. On an odd side, the first half (top or left) is one row or column smaller.
- **Two auctions in a row:** the top or left half first, then the other. Each runs as in section 7.3, including the live bid limit (`LIVE_BID_LIMIT.box`) per auction. One player can win both halves. During the second auction everyone sees who won the first half and what they paid.
- **A half's value:** the items inside it, plus half the cash (the odd unit goes to the second half). An item the cut goes through is split. Each half gets `value / (width + height) × k`, rounded down, where `k` is how many of the item's rows (horizontal cut) or columns (vertical cut) lie in that half. Example: a 2×4 item worth 6,000, cut with 2 rows on each side, gives each half 6,000 / 6 × 2 = 2,000. The two pieces add up to less than the item, so cutting destroys value. With the default settings, a half is worth 48% of the box on average, and cuts destroy about 3% of its value.
- **One reveal:** a winner pays their bid when their half's auction ends. Values, loss shares (section 7.4) and buff bonuses (section 7.8) are paid together at the reveal, after the last auction, so nobody learns a half's value before the other half is sold.
- **Estimate:** the estimated box value (section 7.5) stays an estimate of the whole box. The final auction panel says so while a half is on sale.
- **Results:** the opened box shows the cut and each half's winner. Each sale lists the half's value, the price paid, the profit or loss, the buff bonus and any loss shared. The standings show which half or halves each player won.

### 7.10. Investment Fund ("quỹ đầu tư")

Decided with the project owner, to give a player who falls behind a way back. Implemented in `GameRoom.payInvestmentFund` (`src/server/game/room.ts`).

- **What goes in:** every amount a player actually pays for clues and buffs during a game: personal clue and buff purchases (a free purchase adds nothing) and won clue auctions. Bank fees, box prices and the final call penalty don't go in. The fund starts empty in every game.
- **Payout:** at the reveal, after everything else is settled (box values, loss shares, final call penalty, buffs), `INVESTMENT_FUND_PAYOUT_BP` (30%) of the fund goes to the player with the least money among those who won no box part. With halves, both halves' winners are excluded. Money is the whole balance, the reserve above the stake cap included (section 7.1).
- **Ties:** players tied for the least money split the payout evenly, rounded down.
- **The rest:** the other 70%, any rounding, and the whole fund when every player won a part (or nobody spent anything), stays with the bank. Nothing carries over to the next game.
- **Paid by:** the bank, as an `investment_fund` transaction. Buffs that pay back clue spending (`clue_cashback`) don't take anything out of the fund.
- **Information:** the fund isn't shown during play, because its total would give away private purchases and secret buffs (section 7.5). The results show its total, the payout and who got it.

### 7.11. Results Statistics and Ranking

Display only: no rule depends on these. Built by `GameRoom.recordStandings` (`src/server/game/room.ts`) when the game ends; the UI is `src/components/game/results-standings.tsx`.

- **Standings:** the game's players, richest first, with competition ranks: players with the same money share a rank (1, 1, 3), the same tie rule as winning (section 7.4).
- **Money flow:** for each player, where their money went this game (`MoneyFlow`): money out (clues, including clue auctions; buffs; box bids; bank fees; the final call penalty) and money in (box value, loss shares, buff payouts, the collection bonus, the investment fund). The parts add up to the game's gain or loss. A buff's saving (like a waived fee) isn't a line: the money was never paid.
- **Return on spending:** gain or loss ÷ money out, as a percentage; not shown when the player spent nothing.
- **Room record:** per player, over the games they played in the room: games, wins (ties count as wins), total gain or loss, best and worst game. Kept in memory with the room, so it's lost when the room closes or the server restarts, and a player who leaves and rejoins starts over.
- **Room ranking:** everyone who has played a game in the room, players who sat the last one out included, richest first (money carries over, section 7.7). Shown once the room has a second game or a player who sat one out; before that it would repeat the standings.

### 7.12. Collection Bonus

Decided with the project owner. Admins group catalog items into collections (`/admin/collections`); an item can be in any number of collections, whatever its category. The rule is in `collectionBonus` (`src/shared/collection-bonus.ts`), paid by `GameRoom.settleBoxSales`.

- **Rate:** each collection has its own bonus per item, set by admins (`bonus_per_item_bp`, default 1%, at least 0.01%, no maximum). For each sold part (the whole box, or each half, section 7.9), each collection counts its *different* catalog items in that part; its rate there is that count × its bonus per item: at 1%, 2 different items = 2%. Copies of the same item count once.
- **Minimum:** each collection also has a minimum number of different items (`min_items`, set by admins, default 1, up to 50). A part with fewer of them gets nothing from that collection (its items can still earn another collection's bonus); at the minimum or above, the rate counts all of them (minimum 3, 4 different items at 1% = 4%). The results show collections that fell short ("2 of the 3 needed").
- **Which items earn it:** every item in the part that is in a collection with a rate there earns that rate on its value; each copy of an item earns it. An item in several collections gets only the highest of their rates (on a tie, the first collection by name).
- **Halves:** each half is counted on its own. An item the cut goes through is in both halves: it counts towards both halves' rates, and in each earns the rate on its share of value in that half (section 7.9 cut formula).
- **Base value:** worked out on the box as generated: item buffs (section 7.8) don't change it, and cash never earns it.
- **Paid:** at the reveal, to the part's winner, as a `collection_bonus` transaction; an unsold part pays nobody. On screen it's shown last, after the items are revealed and the buffs applied: one collection at a time, its items light up (cyan, the collection color) with what each earned. Like a buff bonus, it isn't part of the part's value: the loss shared with other players (section 7.4) and the final call penalty don't change. Rule buffs that look at the winner's result (`loss_insurance`, `profit_boost`) count it as money the part paid.
- **Information:** collections are public: the room's Collections tool lists them, their items and the most each can pay, from a snapshot taken at game start (only items box generation can draw; collections left empty by that are hidden). The value estimate and the AI opponents don't include the bonus. Each collection's bonus per item is shown. The results show each part's collections, rates and payouts.
- **Clues and buffs:** collection clues (section 4.5) tell how many different items of a collection the box holds, which collection has the most, which reach their minimum in the whole box, or map a collection's items. Collection buffs (section 7.8: `collection_boost`, `collection_min_reduce`, `collection_share`) raise or share the bonus; what they pay is a `buff_bonus`, shown with the buffs, not in the collection animation.
