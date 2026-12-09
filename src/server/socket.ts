import type { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents,
  InterServerEvents,
  PlayerInfo,
  RoomState,
  ServerToClientEvents,
  SocketData,
} from "@/shared/socket-events";

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

async function getRoomState(io: GameServer, roomId: string): Promise<RoomState> {
  const sockets = await io.in(roomId).fetchSockets();
  const players: PlayerInfo[] = sockets.map((s) => ({ id: s.id, name: s.data.name ?? "Anonymous" }));
  return { roomId, players };
}

async function broadcastRoom(io: GameServer, roomId: string) {
  io.to(roomId).emit("room:state", await getRoomState(io, roomId));
}

async function leaveCurrentRoom(io: GameServer, socket: GameSocket) {
  const { roomId } = socket.data;
  if (!roomId) return;
  await socket.leave(roomId);
  socket.data.roomId = undefined;
  await broadcastRoom(io, roomId);
}

export function registerSocketHandlers(io: GameServer) {
  io.on("connection", (socket) => {
    socket.on("room:join", async ({ roomId, name }, ack) => {
      const trimmedRoom = roomId?.trim();
      const trimmedName = name?.trim();
      if (!trimmedRoom || !trimmedName) {
        ack({ ok: false, error: "Room and name are required" });
        return;
      }
      if (socket.data.roomId !== trimmedRoom) await leaveCurrentRoom(io, socket);

      socket.data.name = trimmedName;
      socket.data.roomId = trimmedRoom;
      await socket.join(trimmedRoom);

      ack({ ok: true, data: await getRoomState(io, trimmedRoom) });
      await broadcastRoom(io, trimmedRoom);
    });

    socket.on("room:leave", () => {
      void leaveCurrentRoom(io, socket);
    });

    socket.on("disconnect", () => {
      // The socket has already left its rooms here; just notify the rest of the room.
      const { roomId } = socket.data;
      if (roomId) void broadcastRoom(io, roomId);
    });
  });
}
