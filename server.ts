// Custom server: one Node HTTP server hosts both Next.js and Socket.IO.
// See node_modules/next/dist/docs/app/guides/custom-server.md
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import next from "next";
import { Server } from "socket.io";
import { runMigrations } from "@/server/db";
import { registerSocketHandlers, type GameServer } from "@/server/socket";

const port = parseInt(process.env.PORT || "3000", 10);
// Listen on every interface by default so other devices on the network can join a game. HOST, not HOSTNAME:
// shells and containers often set HOSTNAME to the machine name.
const hostname = process.env.HOST || "0.0.0.0";
const dev = process.env.NODE_ENV !== "production";

// Bring the SQLite schema up to date before accepting connections.
runMigrations();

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

httpServer.listen(port, hostname, () => {
  console.log(`> Ready (${dev ? "development" : "production"}) on http://localhost:${port}`);
  if (hostname === "0.0.0.0" || hostname === "::") {
    const addresses = Object.values(networkInterfaces())
      .flat()
      .filter((a) => a && a.family === "IPv4" && !a.internal)
      .map((a) => `http://${a!.address}:${port}`);
    for (const url of addresses) console.log(`>   network: ${url}`);
  }
});
