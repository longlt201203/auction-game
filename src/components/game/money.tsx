"use client";

// Money amounts in the game UI, coloured by meaning so gains, losses and prices read at a glance.
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { AnimatedNumber } from "@/components/motion";

/**
 * - price: something being paid or bid (amber)
 * - gain / loss: money received / spent (green / red)
 * - auto: green when positive, red when negative, muted when zero (profit and change figures)
 */
export type MoneyTone = "price" | "gain" | "loss" | "auto";

const TONES = {
  price: "text-amber-600 dark:text-amber-400",
  gain: "text-emerald-600 dark:text-emerald-400",
  loss: "text-red-600 dark:text-red-400",
  zero: "text-muted-foreground",
};

export function Money({
  amount,
  tone,
  signed = false,
  className,
}: {
  amount: number;
  tone: MoneyTone;
  /** Show a + or − sign. For gain/loss the sign follows the tone, so pass a positive amount. */
  signed?: boolean;
  className?: string;
}) {
  const { n } = useI18n();
  const color =
    tone === "auto" ? (amount > 0 ? TONES.gain : amount < 0 ? TONES.loss : TONES.zero) : TONES[tone];
  const sign = !signed
    ? ""
    : tone === "gain"
      ? "+"
      : tone === "loss"
        ? "−"
        : amount > 0
          ? "+"
          : amount < 0
            ? "−"
            : "";
  return (
    <span className={cn("font-semibold tabular-nums", color, className)}>
      {sign}
      {/* Counts to the new amount when it changes (bids, balances), so changes are easy to follow. */}
      <AnimatedNumber value={Math.abs(amount)} format={n} />
    </span>
  );
}
