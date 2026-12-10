// Typed Socket.IO contract (gameplay only; CRUD/admin goes over HTTP, see src/shared/api.ts) shared by the
// server (server.ts / src/server) and the client (src/lib/socket.ts).
// Add every new event here first; both sides get type-checked against it.
import type { GameErrorCode, GameErrorParams } from "@/i18n/errors";
import type { GameView } from "./game";

/**
 * Failures carry an English `error` plus a `code` and `params`, which the client turns into a message in the
 * player's language (src/i18n/errors.ts).
 */
export type AckFailure = { ok: false; error: string; code: GameErrorCode; params: GameErrorParams[GameErrorCode] };
export type Ack<T> = (res: { ok: true; data: T } | AckFailure) => void;

/** Identifies a player across reconnects: a random id generated and kept in the browser (no auth yet). */
export interface PlayerIdentity {
  playerId: string;
  name: string;
}

export interface ClientToServerEvents {
  /** Creates a room and joins it as host; resolves to the room code. */
  /** `bots`: how many AI opponents to seat (0 to MAX_BOTS). */
  "room:create": (payload: PlayerIdentity & { bots?: number }, ack: Ack<{ code: string }>) => void;
  /** Joins (or rejoins, with the same playerId) a room. */
  "room:join": (payload: PlayerIdentity & { code: string }, ack: Ack<GameView>) => void;
  "room:leave": () => void;
  /** Host only: in the lobby, or after a game to start the next one in the same room (money carries over). */
  "game:start": (ack: Ack<null>) => void;
  /** After a game: ready (or not) for the next one. */
  "game:ready": (payload: { ready: boolean }, ack: Ack<null>) => void;
  /** Personal purchase: buy one of your offered clues. */
  "game:buy-clue": (payload: { clueId: string }, ack: Ack<null>) => void;
  /** Personal purchase: buy one of your offered buffs (instead of a clue; they share the purchase limit). */
  "game:buy-buff": (payload: { buffId: string }, ack: Ack<null>) => void;
  /** Finish the personal purchase or shared reveal phase early. */
  "game:done": (ack: Ack<null>) => void;
  /** Call the final auction ("tranh đấu giá"): the box auction follows the phase in progress. Penalty at the reveal. */
  "game:call-final": (ack: Ack<null>) => void;
  /** Sealed opening bid; 0 = pass. Can be changed until the sealed step ends. */
  "auction:sealed-bid": (payload: { amount: number }, ack: Ack<null>) => void;
  /** Live auction raise: at least the current minimum next bid. */
  "auction:raise": (payload: { amount: number }, ack: Ack<null>) => void;
  /** Drop out of the live auction. */
  "auction:pass": (ack: Ack<null>) => void;
}

export interface ServerToClientEvents {
  "game:state": (view: GameView) => void;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InterServerEvents {}

export interface SocketData {
  playerId?: string;
  roomCode?: string;
}
