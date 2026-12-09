// Typed Socket.IO contract shared by the server (server.ts / src/server) and the client (src/lib/socket.ts).
// Add every new event here first; both sides get type-checked against it.

export interface PlayerInfo {
  id: string;
  name: string;
}

export interface RoomState {
  roomId: string;
  players: PlayerInfo[];
}

export type Ack<T> = (res: { ok: true; data: T } | { ok: false; error: string }) => void;

export interface ClientToServerEvents {
  "room:join": (payload: { roomId: string; name: string }, ack: Ack<RoomState>) => void;
  "room:leave": () => void;
}

export interface ServerToClientEvents {
  "room:state": (state: RoomState) => void;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InterServerEvents {}

export interface SocketData {
  name?: string;
  roomId?: string;
}
