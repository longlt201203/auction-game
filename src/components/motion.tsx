"use client";

import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { animate } from "animejs";
import { enter, useAnime, useReducedMotion, type Entrance } from "@/lib/motion";

/**
 * Animates its element in when it mounts. Give it a `key` to replay the entrance when something changes.
 * With `stagger`, its direct children enter one after another instead of the element itself.
 */
export function MotionIn({
  as = "div",
  variant = "rise",
  delay = 0,
  stagger,
  className,
  children,
}: {
  as?: "div" | "li" | "ul" | "span" | "section";
  variant?: Entrance;
  /** Delay in ms before the (first) entrance. */
  delay?: number;
  /** Ms between children; animates the children rather than the element. */
  stagger?: number;
  className?: string;
  children?: ReactNode;
}) {
  const ref = useAnime<HTMLElement>((root) => {
    if (stagger === undefined) enter(root, variant, delay);
    else enter(root.children, variant, (i) => delay + i * stagger);
  }, []);
  return createElement(as, { ref, className }, children);
}

/**
 * A number that counts to its new value when it changes (not on mount). `format` turns the shown value
 * into text, for example the player's number format.
 */
export function AnimatedNumber({
  value,
  format,
  duration = 700,
  className,
}: {
  value: number;
  format: (v: number) => string;
  duration?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  // Where the count currently is, so a change mid-count continues from there.
  const current = useRef(value);
  useEffect(() => {
    if (reduced) return;
    const state = { v: current.current };
    const animation = animate(state, {
      v: value,
      duration,
      ease: "outExpo",
      modifier: Math.round,
      onUpdate: () => {
        current.current = state.v;
        setShown(state.v);
      },
    });
    return () => {
      animation.pause();
    };
  }, [value, duration, reduced]);
  return <span className={className}>{format(reduced ? value : shown)}</span>;
}
