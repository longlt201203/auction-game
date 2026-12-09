"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_NAME_LENGTH } from "@/components/game/name-form";
import { useSocket } from "@/hooks/use-socket";
import { usePlayerIdentity } from "@/lib/player-identity";
import { LanguageSwitcher, useI18n } from "@/i18n";
import { ACK_TIMEOUT_MS } from "@/lib/socket";
import { MAX_PLAYERS, MIN_PLAYERS, STARTING_BALANCE } from "@/shared/game-constants";

/** Start screen: pick a name, then create a game or join one with its code. */
export function Home() {
  const router = useRouter();
  const { socket, connected } = useSocket();
  const { identity, setName } = usePlayerIdentity();
  const { t, n, error } = useI18n();
  const [nameInput, setNameInput] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);

  const name = (nameInput ?? identity?.name ?? "").trim();

  // Back on the start screen: give up any seat this tab still holds (a no-op when there is none).
  useEffect(() => {
    socket.emit("room:leave");
  }, [socket]);

  /** Saves the typed name; returns the identity to use, or null when the name is missing. */
  function saveName() {
    if (!name) {
      toast.error(t.home.enterNameFirst);
      return null;
    }
    return identity && identity.name === name ? identity : setName(name);
  }

  function create() {
    const me = saveName();
    if (!me) return;
    setCreating(true);
    socket.timeout(ACK_TIMEOUT_MS).emit("room:create", me, (err, res) => {
      if (err) {
        setCreating(false);
        toast.error(t.common.noResponse);
      } else if (res.ok) {
        router.push(`/room/${res.data.code}`);
      } else {
        setCreating(false);
        toast.error(error(res));
      }
    });
  }

  function join(e: FormEvent) {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed || !saveName()) return;
    router.push(`/room/${trimmed}`);
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-2xl">{t.home.title}</CardTitle>
          <LanguageSwitcher />
        </div>
        <CardDescription>
          {t.home.description({ min: MIN_PLAYERS, max: MAX_PLAYERS, money: n(STARTING_BALANCE) })}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="grid gap-2">
          <Label htmlFor="player-name">{t.home.yourName}</Label>
          <Input
            id="player-name"
            value={nameInput ?? identity?.name ?? ""}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder={t.home.namePlaceholder}
            disabled={identity === undefined}
          />
        </div>

        <Button onClick={create} disabled={!connected || creating || !name}>
          <PlusIcon /> {creating ? t.home.creating : t.home.create}
        </Button>

        <form onSubmit={join} className="grid gap-2">
          <Label htmlFor="room-code">{t.home.joinWithCode}</Label>
          <div className="flex gap-2">
            <Input
              id="room-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABCDE"
              maxLength={8}
              className="font-mono tracking-widest uppercase"
            />
            <Button type="submit" variant="outline" disabled={!code.trim() || !name}>
              {t.home.join}
            </Button>
          </div>
        </form>

        {!connected && <p className="text-sm text-muted-foreground">{t.home.connecting}</p>}
      </CardContent>
    </Card>
  );
}
