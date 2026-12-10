import { Suspense } from "react";
import type { Metadata } from "next";
import { GameRoom } from "@/components/game/game-room";
import { ThemeEffects } from "@/components/theme/theme-effects";

export const metadata: Metadata = {
  title: "Game · Mystery Box Auction",
};

export default function RoomPage({ params }: PageProps<"/room/[code]">) {
  return (
    <main className="flex flex-1 flex-col items-center gap-4 p-4 sm:p-6">
      <ThemeEffects />
      {/* With Cache Components, params are runtime data and must be read inside a Suspense boundary. */}
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        {params.then(({ code }) => (
          <GameRoom code={decodeURIComponent(code).toUpperCase()} />
        ))}
      </Suspense>
    </main>
  );
}
