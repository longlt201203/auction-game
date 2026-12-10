import Link from "next/link";
import { Home as HomeScreen } from "@/components/game/home";
import { RulesCard } from "@/components/game/rules-card";
import { ThemeEffects } from "@/components/theme/theme-effects";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <ThemeEffects />
      <HomeScreen />
      <RulesCard className="w-full max-w-md" />
      <Link href="/admin" className="text-sm text-muted-foreground hover:text-foreground">
        Admin →
      </Link>
    </main>
  );
}
