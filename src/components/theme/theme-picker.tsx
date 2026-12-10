"use client";

import { Popover } from "@base-ui/react/popover";
import {
  FeatherIcon,
  FlameIcon,
  Flower2Icon,
  MoonStarIcon,
  SnowflakeIcon,
  SpadeIcon,
  WavesIcon,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "@/i18n";
import { useReducedMotion } from "@/lib/motion";
import { THEMES, type ThemeId } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { setTheme, setThemeEffects, useTheme, useThemeEffects } from "./theme-store";

const THEME_ICONS: Record<ThemeId, LucideIcon> = {
  midnight: MoonStarIcon,
  winter: SnowflakeIcon,
  casino: SpadeIcon,
  velvet: Flower2Icon,
  abyss: WavesIcon,
  ember: FlameIcon,
  moon: FeatherIcon,
};

/**
 * A small picture of a theme in its own palette (`data-theme` on the element switches the CSS variables):
 * its backdrop glow, a card, a bit of box grid and the theme's icon in its accent colour.
 */
function ThemePreview({ theme, className }: { theme: ThemeId; className?: string }) {
  const Icon = THEME_ICONS[theme];
  return (
    <span
      data-theme={theme}
      aria-hidden
      className={cn("relative flex overflow-hidden rounded-md bg-background", className)}
      style={{ backgroundImage: "radial-gradient(120% 90% at 50% -20%, var(--glow-top), transparent 70%), radial-gradient(100% 80% at 100% 120%, var(--glow-bottom), transparent 70%)" }}
    >
      <span className="absolute inset-y-2 left-2 w-2/5 rounded-sm bg-card ring-1 ring-foreground/10" />
      <span className="absolute top-2 right-2 bottom-2 grid w-2/5 grid-cols-3 gap-px rounded-sm border border-grid-frame bg-grid p-px">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className={cn("rounded-[1px] border border-dashed border-grid-cell", i === 4 && "border-solid border-primary bg-primary/40")} />
        ))}
      </span>
      <Icon className="absolute top-1/2 left-[calc(20%+0.5rem)] size-4 -translate-1/2 text-primary" />
    </span>
  );
}

/** The theme button (next to the language switcher): opens the theme list and the effects switch. */
export function ThemePicker({ className }: { className?: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const effects = useThemeEffects();
  const reducedMotion = useReducedMotion();
  const Icon = THEME_ICONS[theme];
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={t.theme.label}
        title={t.theme.label}
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-md border text-primary transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted",
          className,
        )}
      >
        <Icon className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="isolate z-50">
          <Popover.Popup className="w-76 origin-(--transform-origin) rounded-lg bg-popover p-3 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95">
            <Popover.Title className="mb-2 text-sm font-medium">{t.theme.label}</Popover.Title>
            <div role="radiogroup" aria-label={t.theme.label} className="grid grid-cols-2 gap-2">
              {THEMES.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={id === theme}
                  onClick={() => setTheme(id)}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                    id === theme && "border-primary bg-muted",
                  )}
                >
                  <ThemePreview theme={id} className="h-12 w-full" />
                  <span className="px-0.5">
                    <span className="block text-sm font-medium">{t.theme.names[id].name}</span>
                    <span className="block text-xs leading-snug text-muted-foreground">{t.theme.names[id].tagline}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-start justify-between gap-3 border-t pt-3">
              <div>
                <div className="text-sm font-medium" id="theme-effects-label">
                  {t.theme.effects}
                </div>
                <div className="text-xs text-muted-foreground">
                  {reducedMotion && effects ? t.theme.effectsReducedMotion : t.theme.effectsHint}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={effects}
                aria-labelledby="theme-effects-label"
                onClick={() => setThemeEffects(!effects)}
                className={cn(
                  "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  effects ? "border-primary bg-primary" : "bg-input",
                )}
              >
                <span
                  className={cn(
                    "block size-3.5 rounded-full bg-foreground shadow transition-transform",
                    effects ? "translate-x-4.5 bg-primary-foreground" : "translate-x-0.5",
                  )}
                />
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
