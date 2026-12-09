"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useSocket } from "@/hooks/use-socket";
import type { RoomState } from "@/shared/socket-events";

/** Minimal room lobby proving the Socket.IO round trip. Replace with real game UI. */
export function Lobby() {
  const { socket, connected } = useSocket();
  const [name, setName] = useState("");
  const [roomId, setRoomId] = useState("");
  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    socket.on("room:state", setRoom);
    return () => {
      socket.off("room:state", setRoom);
    };
  }, [socket]);

  function join(e: FormEvent) {
    e.preventDefault();
    setError(null);
    socket.emit("room:join", { roomId, name }, (res) => {
      if (res.ok) setRoom(res.data);
      else setError(res.error);
    });
  }

  function leave() {
    socket.emit("room:leave");
    setRoom(null);
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          Mystery Box Auction
          <Badge variant={connected ? "default" : "secondary"}>{connected ? "Connected" : "Disconnected"}</Badge>
        </CardTitle>
        <CardDescription>{room ? `Room ${room.roomId}` : "Join a room to start"}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {room ? (
          <>
            <ul className="flex flex-col gap-1 text-sm">
              {room.players.map((p) => (
                <li key={p.id}>
                  {p.name}
                  {p.id === socket.id && <span className="text-muted-foreground"> (you)</span>}
                </li>
              ))}
            </ul>
            <Button variant="outline" onClick={leave}>
              Leave room
            </Button>
          </>
        ) : (
          <form onSubmit={join} className="flex flex-col gap-3">
            <Input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="Room ID" value={roomId} onChange={(e) => setRoomId(e.target.value)} />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={!connected}>
              Join room
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
