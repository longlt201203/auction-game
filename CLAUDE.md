# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Stack

- **Next.js 16**, App Router, Turbopack, with `cacheComponents` enabled. This version differs from older Next.js; read the relevant guide in `node_modules/next/dist/docs/` before using a Next API (see AGENTS.md).
- **Socket.IO 4**, attached to the same HTTP server as Next.js through a custom server.
- **Bun** is both the package manager (`bun.lock`) and the runtime for the custom server. Do not use npm or pnpm.
- **UI:** Tailwind CSS v4 and shadcn/ui (style `base-nova`, built on `@base-ui/react`, not Radix). Add components with `bunx shadcn@latest add <name>`; they go in `src/components/ui/`. `cn()` comes from the `cn` package, re-exported in `src/lib/utils.ts`.

## Commands

```bash
bun install
bun run dev        # bun server.ts: Next dev + Socket.IO on http://localhost:3000
bun run build      # next build
bun run start      # NODE_ENV=production bun server.ts (run build first)
bun run lint       # eslint
bun run typecheck  # next typegen && tsc --noEmit (typegen gives the global LayoutProps/PageProps types)
```

There is no test framework yet. To verify a change, run only lint, typecheck and build. Do not start the server, open a browser or run integration tests; the user does the runtime testing.

## Architecture

- `server.ts` is the entry point, not `next dev` or `next start`. It creates one `http.Server`, passes it to `next({ httpServer })`, and attaches Socket.IO to it with `destroyUpgrade: false`, so the Next HMR websocket upgrades still work. Requests under `/socket.io` are left for Socket.IO; everything else goes to Next's handler. It imports from `@/…`; Bun resolves the tsconfig paths.
- `src/shared/socket-events.ts` is the single typed contract: `ClientToServerEvents`, `ServerToClientEvents` and `SocketData`. Add or change an event here first, and the server and client are then both type-checked against it. Events are named `domain:action` (for example `room:join`). Requests that need a reply use an `Ack<T>` callback (`{ ok, data } | { ok, error }`).
- `src/server/` holds server-only game logic. `registerSocketHandlers(io)` in `socket.ts` wires the handlers. Rooms are Socket.IO rooms. Per-player state is kept in `socket.data`. Room state is rebuilt with `io.in(room).fetchSockets()`, and there is no persistence yet.
- The client side is `src/lib/socket.ts`, a browser singleton that is not auto-connected, and `src/hooks/use-socket.ts`, which connects on mount and reports `connected`. Components that use sockets must be client components.
- `src/components/lobby.tsx` is a placeholder join-room UI that proves the round trip works. Replace it with the real game UI.

## Game design

The design spec is [docs/auction-game-core-concept.md](docs/auction-game-core-concept.md). In short:

- **Game flow:** 4 clue rounds, then a final mystery box auction, then the reveal.
- **Each clue round has 3 phases, in order:** personal clue purchase, shared clue reveal, clue auction.
- **Box:** a 12×12 grid.
- **Items:** each has
  - a size `n × m` with `1 ≤ n, m ≤ 4`;
  - a rarity, from lowest to highest `C < B < A < S < Z`;
  - a category: Food, Jewelry, Household Goods or Electronics;
  - a value.
- **Cash:** optional, with `CashValue = TotalItemValue × CashRatio`, where `CashRatio` is 0 (no cash) or between 0.01 and 0.40.

The doc leaves these undefined: auction rules, scoring, balancing parameters and clue mechanics. Don't invent them silently. Ask the user, or record the decision in `docs/`.
