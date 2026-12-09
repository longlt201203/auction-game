// Custom server: one Node HTTP server hosts both Next.js and Socket.IO.
// See node_modules/next/dist/docs/app/guides/custom-server.md
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { registerSocketHandlers, type GameServer } from "@/server/socket";

const port = parseInt(process.env.PORT || "3000", 10);
const hostname = process.env.HOSTNAME || "localhost";
const dev = process.env.NODE_ENV !== "production";

const httpServer = createServer();
const app = next({ dev, hostname, port, httpServer });
const handle = app.getRequestHandler();

await app.prepare();

httpServer.on("request", (req, res) => {
  // Socket.IO handles its own long-polling requests on /socket.io.
  if (req.url?.startsWith("/socket.io")) return;
  void handle(req, res);
});

const io: GameServer = new Server(httpServer, {
  // Leave non-Socket.IO upgrade requests (e.g. Next.js HMR) alone.
  destroyUpgrade: false,
});
registerSocketHandlers(io);

httpServer.listen(port, () => {
  console.log(`> Ready on http://${hostname}:${port} (${dev ? "development" : "production"})`);
});
