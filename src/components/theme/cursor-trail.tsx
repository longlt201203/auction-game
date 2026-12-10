"use client";

// The cursor's effect: a trail of the theme's particles behind the mouse, and a burst where it clicks. Cursor
// images can't animate, so the cursor itself is a still picture (themes.css, public/cursors/) and this canvas
// does the moving part. Drawn with the ambient particles' sprites.
//
// Performance: the loop only runs while particles are alive, so a still mouse costs nothing, and each frame
// clears only the area the last frame drew on. Mouse and pen only (no trail under a finger); the caller mounts
// it only when effects are on and reduced motion is not asked for.
import { useEffect, useRef } from "react";
import { sprite, type ParticleKind } from "./ambient-particles";

export interface CursorTrailStyle {
  /** Picked at random for each particle. */
  particles: { kind: ParticleKind; colors: string[]; size: [number, number] }[];
  /** px/s² downwards; negative rises (bubbles, embers). */
  gravity: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vr: number;
  age: number;
  life: number;
  img: HTMLCanvasElement;
}

/** Most particles alive at once; the oldest make way. */
const MAX = 90;
/** A new trail particle every this many px of mouse travel. */
const SPACING = 14;
const BURST = 14;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function CursorTrail({ trail }: { trail: CursorTrailStyle }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !window.matchMedia("(pointer: fine)").matches) return;

    const sparks: Spark[] = [];
    let raf = 0;
    let last = 0;
    // What the last frame drew on, to clear just that.
    let dirty: { x0: number; y0: number; x1: number; y1: number } | null = null;
    let travel = 0;
    let lastPos: { x: number; y: number } | null = null;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirty = null;
    };

    const add = (x: number, y: number, speed: number) => {
      const style = trail.particles[Math.floor(Math.random() * trail.particles.length)];
      const img = sprite(style.kind, style.colors[Math.floor(Math.random() * style.colors.length)]);
      if (!img) return;
      const angle = rand(0, Math.PI * 2);
      const v = rand(speed * 0.4, speed);
      if (sparks.length >= MAX) sparks.shift();
      sparks.push({
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        size: rand(...style.size),
        rot: rand(0, Math.PI * 2),
        vr: rand(-3, 3),
        age: 0,
        life: rand(0.55, 1.05),
        img,
      });
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (dirty) ctx.clearRect(dirty.x0, dirty.y0, dirty.x1 - dirty.x0, dirty.y1 - dirty.y0);
      dirty = null;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        if (s.age >= s.life) {
          sparks.splice(i, 1);
          continue;
        }
        // A little drag, so a burst slows down before it drifts.
        s.vx *= 1 - 2.2 * dt;
        s.vy = s.vy * (1 - 2.2 * dt) + trail.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vr * dt;
        const left = 1 - s.age / s.life;
        const size = s.size * (0.4 + 0.6 * left);
        ctx.globalAlpha = Math.min(1, left * 1.4);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.drawImage(s.img, -size / 2, -size / 2, size, size);
        ctx.restore();
        const r = size;
        dirty = dirty
          ? {
              x0: Math.min(dirty.x0, s.x - r),
              y0: Math.min(dirty.y0, s.y - r),
              x1: Math.max(dirty.x1, s.x + r),
              y1: Math.max(dirty.y1, s.y + r),
            }
          : { x0: s.x - r, y0: s.y - r, x1: s.x + r, y1: s.y + r };
      }
      ctx.globalAlpha = 1;
      // Nothing left to draw: stop until the mouse moves again.
      raf = sparks.length > 0 || dirty ? requestAnimationFrame(frame) : 0;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const pos = { x: e.clientX, y: e.clientY };
      if (lastPos) travel += Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y);
      lastPos = pos;
      // A fast flick adds a few at once, not one per event.
      for (let n = 0; travel >= SPACING && n < 3; n++) {
        travel -= SPACING;
        add(pos.x, pos.y, 25);
      }
      travel = Math.min(travel, SPACING);
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      for (let i = 0; i < BURST; i++) add(e.clientX, e.clientY, 170);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [trail]);

  // Above dialogs (z-50) and confetti (z-60); it never takes clicks.
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[70] h-dvh w-dvw" />;
}
