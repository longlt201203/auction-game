// In-memory registry of live game rooms, keyed by room code. Rooms don't survive a server restart:
// abandonStaleGames() marks their DB rows as abandoned at startup.
import { randomInt } from "node:crypto";
import { GameRoom } from "./room";
import * as db from "./persistence";

/** No 0/O, 1/I/L: codes are read aloud and typed by hand. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

// Kept on globalThis so dev reloads of this module don't lose running rooms.
const globalRooms = globalThis as unknown as { __gameRooms?: Map<string, GameRoom> };
const rooms = (globalRooms.__gameRooms ??= new Map<string, GameRoom>());

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase();
}

function newCode(): string {
  for (;;) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    if (!rooms.has(code) && !db.isRoomCodeTaken(code)) return code;
  }
}

export function createRoom(onChange: (room: GameRoom) => void): GameRoom {
  const code = newCode();
  const room = new GameRoom(code, db.createGame(code), onChange, (r) => {
    if (rooms.get(r.code) === r) rooms.delete(r.code);
  });
  rooms.set(code, room);
  return room;
}

export function getRoom(code: string): GameRoom | undefined {
  return rooms.get(normalizeRoomCode(code));
}
