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

After all four clue rounds are completed, all players enter the final auction. Players use the information they have gathered to estimate the value of the mystery box and submit bids to acquire it.

After the auction concludes, the contents of the mystery box are revealed.

## 3. Mystery Box

Each mystery box is represented by a two-dimensional grid.

| Property | Value |
| --- | --- |
| Width | 12 cells |
| Height | 12 cells |
| Total capacity | 144 cells |
| Contents | Items and optional cash |

## 4. Item System

Each item has a size, rarity, category, and monetary value.

### 4.1. Item Size

Each item has a rectangular size of `n × m`, where both dimensions are integers between 1 and 4, inclusive.

- Minimum size: `1 × 1` (1 cell).
- Maximum size: `4 × 4` (16 cells).
- Occupied area: `n × m` cells.

### 4.2. Item Rarity

There are five rarity tiers, listed from lowest to highest:

| Tier | Rarity |
| --- | --- |
| C | Lowest |
| B | |
| A | |
| S | |
| Z | Highest |

### 4.3. Item Categories

Items can belong to one of the following categories:

- Food
- Jewelry
- Household Goods
- Electronics

### 4.4. Item Value

Each item has a monetary value that contributes to the total value of the mystery box.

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

This document defines the core game concept only. Detailed mechanics, balancing parameters, auction rules, scoring rules, technical architecture, and additional features are intentionally left unspecified for future design decisions.
