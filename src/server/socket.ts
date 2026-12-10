// Socket.IO gameplay handlers. Each socket joins the Socket.IO room named after its game's room code; after any
// change the server sends every socket in it its own personalized view (GameRoom.viewFor).
import type { Server, Socket } from "socket.io";
import { abandonStaleGames } from "@/server/game/persistence";
import { GameError, type GameRoom } from "@/server/game/room";
import { createRoom, getRoom } from "@/server/game/rooms";
import { MAX_BOTS } from "@/shared/game-constants";
import type {
  Ack,
  ClientToServerEvents,
  InterServerEvents,
  PlayerIdentity,
  ServerToClientEvents,
  SocketData,
} from "@/shared/socket-events";

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
export type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

const PLAYER_ID = /^[A-Za-z0-9-]{8,64}$/;
const MAX_NAME_LENGTH = 24;

function parseIdentity({ playerId, name }: PlayerIdentity): PlayerIdentity {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (typeof playerId !== "string" || !PLAYER_ID.test(playerId)) throw new GameError("invalid_player_id");
  if (!trimmed) throw new GameError("name_required");
  if (trimmed.length > MAX_NAME_LENGTH) throw new GameError("name_too_long", { max: MAX_NAME_LENGTH });
  return { playerId, name: trimmed };
}

/** Runs an action and acks the result; GameErrors become { ok: false } and anything else is logged. */
function respond<T>(ack: Ack<T> | undefined, fn: () => T) {
  try {
    const data = fn();
    ack?.({ ok: true, data });
  } catch (err) {
    if (!(err instanceof GameError)) console.error("[socket]", err);
    const e = err instanceof GameError ? err : new GameError("internal");
    ack?.({ ok: false, error: e.message, code: e.code, params: e.params });
  }
}

export function registerSocketHandlers(io: GameServer) {
  const stale = abandonStaleGames();
  if (stale > 0) console.log(`> Marked ${stale} unfinished game(s) from a previous run as abandoned`);

  /** Sends each connected player in the room their own view. */
  const broadcast = (room: GameRoom) => {
    for (const socket of io.sockets.sockets.values()) {
      if (socket.data.roomCode !== room.code || !socket.data.playerId) continue;
      const view = room.viewFor(socket.data.playerId);
      if (view) socket.emit("game:state", view);
    }
  };

  io.on("connection", (socket: GameSocket) => {
    const currentRoom = (): GameRoom => {
      const room = socket.data.roomCode ? getRoom(socket.data.roomCode) : undefined;
      if (!room || !socket.data.playerId) throw new GameError("not_in_game");
      return room;
    };

    const leaveCurrent = (explicit: boolean) => {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) return;
      socket.data.roomCode = undefined;
      void socket.leave(roomCode);
      getRoom(roomCode)?.leave(playerId, socket.id, explicit);
    };

    const enter = (room: GameRoom, identity: PlayerIdentity) => {
      if (socket.data.roomCode && socket.data.roomCode !== room.code) leaveCurrent(true);
      room.join(identity.playerId, identity.name, socket.id);
      socket.data.playerId = identity.playerId;
      socket.data.roomCode = room.code;
      void socket.join(room.code);
    };

    socket.on("room:create", (payload, ack) =>
      respond(ack, () => {
        const identity = parseIdentity(payload);
        const room = createRoom(broadcast);
        enter(room, identity);
        const bots = Number.isInteger(payload.bots) ? Math.min(Math.max(payload.bots as number, 0), MAX_BOTS) : 0;
        room.addBots(bots);
        return { code: room.code };
      }),
    );

    socket.on("room:join", (payload, ack) =>
      respond(ack, () => {
        const identity = parseIdentity(payload);
        const room = typeof payload.code === "string" ? getRoom(payload.code) : undefined;
        if (!room) throw new GameError("room_not_found");
        enter(room, identity);
        return room.viewFor(identity.playerId)!;
      }),
    );

    /** Runs a player action on the socket's current room; acks null on success. */
    const act = (ack: Ack<null> | undefined, fn: (room: GameRoom, playerId: string) => void) =>
      respond(ack, () => {
        fn(currentRoom(), socket.data.playerId!);
        return null;
      });

    socket.on("room:leave", () => leaveCurrent(true));

    socket.on("game:start", (ack) => act(ack, (room, id) => room.start(id)));
    socket.on("game:ready", (payload, ack) => act(ack, (room, id) => room.setReady(id, payload?.ready === true)));
    socket.on("game:buy-clue", (payload, ack) => act(ack, (room, id) => room.buyClue(id, String(payload?.clueId))));
    socket.on("game:buy-buff", (payload, ack) => act(ack, (room, id) => room.buyBuff(id, String(payload?.buffId))));
    socket.on("game:done", (ack) => act(ack, (room, id) => room.done(id)));
    socket.on("game:call-final", (ack) => act(ack, (room, id) => room.callFinal(id)));
    socket.on("auction:sealed-bid", (payload, ack) =>
      act(ack, (room, id) => room.sealedBid(id, Number(payload?.amount))),
    );
    socket.on("auction:raise", (payload, ack) => act(ack, (room, id) => room.raise(id, Number(payload?.amount))));
    socket.on("auction:pass", (ack) => act(ack, (room, id) => room.pass(id)));

    socket.on("disconnect", () => leaveCurrent(false));
  });
}
