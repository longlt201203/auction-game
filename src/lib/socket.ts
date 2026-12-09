"use client";

import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@/shared/socket-events";

export type GameClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameClientSocket | null = null;

/** How long to wait for the server to acknowledge a request. */
export const ACK_TIMEOUT_MS = 8_000;

/** A request with no acknowledgement shows t.common.noResponse (e.g. a dev server started before its socket handlers changed). */

/** Browser-wide singleton; connects to the same origin that served the page (see server.ts). */
export function getSocket(): GameClientSocket {
  if (!socket) socket = io({ autoConnect: false });
  return socket;
}
