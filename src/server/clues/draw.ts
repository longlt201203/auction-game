// Drawing clues for a game: weighted, skipping clues that don't apply to the box.
// Any clue can be drawn in any phase of any round.
//
// Repeats:
// - shared reveal and clue auction clues are public: each is drawn at most once per game, and is no longer
//   offered for personal purchase once drawn;
// - personal purchase offers are drawn per player: a player is never offered the same clue twice, but different
//   players can be offered the same clue (kinds with a random element, like `region`, may then answer differently).
import { CLUE_DRAW_COUNTS, CLUE_PHASES, CLUE_ROUNDS, type CluePhase } from "@/shared/game-constants";
import type { ClueContent, ClueDefinition, ClueDrawStep } from "@/shared/clues";
import { buildClue, type ClueContext } from "./evaluate";

type Rng = () => number;

/** Draws up to `count` clues, skipping definition ids in `exclude`. */
export function drawClues({
  definitions,
  ctx,
  count,
  exclude,
  rng,
}: {
  definitions: ClueDefinition[];
  ctx: ClueContext;
  count: number;
  exclude: ReadonlySet<string>;
  rng: Rng;
}): ClueContent[] {
  const pool = definitions.filter((d) => !exclude.has(d.id));
  const drawn: ClueContent[] = [];
  while (drawn.length < count && pool.length > 0) {
    const total = pool.reduce((sum, d) => sum + d.weight, 0);
    let roll = rng() * total;
    let index = pool.findIndex((d) => (roll -= d.weight) < 0);
    if (index === -1) index = pool.length - 1;
    const [def] = pool.splice(index, 1);
    const clue = buildClue(def, ctx, rng);
    if (clue) drawn.push(clue); // null: doesn't apply to this box, try another
  }
  return drawn;
}

/**
 * Tracks what has been drawn in one game, so draws follow the repeat rules above.
 * Call the methods in play order (each round: personal purchase, shared reveal, clue auction).
 */
export class GameClueDrawer {
  /** Clues revealed to everyone or auctioned. */
  private readonly publicIds = new Set<string>();
  /** Per player: clues they have been offered. */
  private readonly offeredIds = new Map<string, Set<string>>();

  constructor(
    private readonly definitions: ClueDefinition[],
    private readonly ctx: ClueContext,
    private readonly rng: Rng,
  ) {}

  /** Personal purchase offers for one player. */
  personalOffers(playerId: string, count = CLUE_DRAW_COUNTS.personal_purchase): ClueContent[] {
    const offered = this.offeredIds.get(playerId) ?? new Set<string>();
    this.offeredIds.set(playerId, offered);
    const clues = drawClues({
      definitions: this.definitions,
      ctx: this.ctx,
      count,
      exclude: new Set([...this.publicIds, ...offered]),
      rng: this.rng,
    });
    for (const c of clues) offered.add(c.definitionId);
    return clues;
  }

  /** Shared reveal or clue auction draw, the same for every player. */
  publicClues(phase: Exclude<CluePhase, "personal_purchase">, count = CLUE_DRAW_COUNTS[phase]) {
    const clues = drawClues({
      definitions: this.definitions,
      ctx: this.ctx,
      count,
      exclude: this.publicIds,
      rng: this.rng,
    });
    for (const c of clues) this.publicIds.add(c.definitionId);
    return clues;
  }
}

/** Draws the clues of a whole game for the given players: every round and phase, in play order. */
export function drawGameClues(
  definitions: ClueDefinition[],
  ctx: ClueContext,
  rng: Rng,
  playerIds: string[],
): ClueDrawStep[] {
  const drawer = new GameClueDrawer(definitions, ctx, rng);
  const steps: ClueDrawStep[] = [];
  for (let round = 1; round <= CLUE_ROUNDS; round++) {
    for (const phase of CLUE_PHASES) {
      steps.push(
        phase === "personal_purchase"
          ? { round, phase, offers: playerIds.map((playerId) => ({ playerId, clues: drawer.personalOffers(playerId) })) }
          : { round, phase, clues: drawer.publicClues(phase) },
      );
    }
  }
  return steps;
}
