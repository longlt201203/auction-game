"use client";

import { Popover } from "@base-ui/react/popover";
import { Volume1Icon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { useI18n } from "@/i18n";
import { playSound, setSoundMuted, setSoundVolume, useSoundMuted, useSoundVolume } from "@/lib/sound";
import { cn } from "@/lib/utils";

/** The sound button (next to the theme picker): sound effects on or off, and their volume. */
export function SoundToggle({ className }: { className?: string }) {
  const { t } = useI18n();
  const muted = useSoundMuted();
  const volume = useSoundVolume();
  const off = muted || volume === 0;
  const Icon = off ? VolumeXIcon : volume < 0.5 ? Volume1Icon : Volume2Icon;
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={t.sound.label}
        title={t.sound.label}
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-md border transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted",
          off ? "text-muted-foreground" : "text-primary",
          className,
        )}
      >
        <Icon className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="isolate z-50">
          <Popover.Popup className="w-64 origin-(--transform-origin) rounded-lg bg-popover p-3 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Popover.Title className="text-sm font-medium" id="sound-effects-label">
                  {t.sound.effects}
                </Popover.Title>
                <div className="text-xs text-muted-foreground">{t.sound.hint}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!muted}
                aria-labelledby="sound-effects-label"
                onClick={() => {
                  setSoundMuted(!muted);
                  if (muted) playSound("coin");
                }}
                className={cn(
                  "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  !muted ? "border-primary bg-primary" : "bg-input",
                )}
              >
                <span
                  className={cn(
                    "block size-3.5 rounded-full bg-foreground shadow transition-transform",
                    !muted ? "translate-x-4.5 bg-primary-foreground" : "translate-x-0.5",
                  )}
                />
              </button>
            </div>
            <label className={cn("mt-3 flex items-center gap-3 border-t pt-3 text-sm", muted && "opacity-50")}>
              <span className="shrink-0">{t.sound.volume}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(volume * 100)}
                disabled={muted}
                onChange={(e) => {
                  setSoundVolume(Number(e.target.value) / 100);
                  // A sample at the new level (repeats are throttled while dragging).
                  playSound("tick");
                }}
                className="h-1.5 w-full cursor-pointer accent-primary disabled:cursor-not-allowed"
              />
              <span className="w-8 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                {Math.round(volume * 100)}
              </span>
            </label>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
