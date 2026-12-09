"use client";

import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@/shared/socket-events";

export type GameClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameClientSocket | null = null;

/** Browser-wide singleton; connects to the same origin that served the page (see server.ts). */
export function getSocket(): GameClientSocket {
  if (!socket) socket = io({ autoConnect: false });
  return socket;
}
