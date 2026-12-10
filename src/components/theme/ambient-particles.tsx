"use client";

// A full-screen canvas of ambient particles (snow, embers, bubbles…) for theme effects. Each particle kind has
// a sprite (drawn once per colour, then scaled with drawImage) and its own motion. The loop pauses while the
// tab is hidden. The caller only mounts this when effects are on and reduced motion is not asked for.
//
// Performance: the canvas is drawn at 1 device pixel per CSS pixel at most (particles are soft, so a sharper
// canvas only costs fill rate: 4× the pixels on a 2× screen). And when frames keep running late, the particle
// count halves (down to QUALITY_FLOOR), so a slow machine trades particles for a smooth game.
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type ParticleKind =
  | "snow"
  | "flake"
  | "star"
  | "meteor"
  | "glint"
  | "petal"
  | "bubble"
  | "mote"
  | "ember"
  | "feather"
  | "crystal";

export interface Emitter {
  kind: ParticleKind;
  /** Particles per 100 000 px² of viewport, at most `max`. */
  density: number;
  max: number;
  /** Diameter in px. */
  size: [number, number];
  /** px/s along the kind's direction (down for snow and petals, up for bubbles and embers). */
  speed: [number, number];
  /** Colours without alpha: `oklch(L C H)`. */
  colors: string[];
  opacity: [number, number];
}

interface Particle {
  x: number;
  y: number;
  /** Horizontal centre the particle sways around. */
  ox: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  rot: number;
  vr: number;
  phase: number;
  freq: number;
  sway: number;
  /** Seconds; for meteors, negative while waiting. */
  age: number;
  life: number;
  sprite: HTMLCanvasElement | null;
}

/** The lowest share of each emitter's particles kept on a slow machine. */
const QUALITY_FLOOR = 0.25;
/** A frame slower than this counts as late (s): under ~35 fps. */
const LATE_FRAME = 0.028;
/** Seconds of late frames, net of good ones, before the particle count halves. */
const LATE_BUDGET = 1.5;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** `oklch(L C H)` with an alpha. */
function withAlpha(color: string, alpha: number) {
  return color.replace(/\)\s*$/, ` / ${alpha})`);
}

// ---------------------------------------------------------------------------------------------------------
// Sprites
// ---------------------------------------------------------------------------------------------------------

const SPRITE = 64;
const sprites = new Map<string, HTMLCanvasElement>();

/** A particle kind's picture in a colour, drawn once and cached (also used by the cursor trail). */
export function sprite(kind: ParticleKind, color: string): HTMLCanvasElement | null {
  if (kind === "meteor") return null;
  const key = `${kind}|${color}`;
  const cached = sprites.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SPRITE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const c = SPRITE / 2;
  const soft = (inner: number) => {
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, withAlpha(color, 1));
    g.addColorStop(inner, withAlpha(color, 0.8));
    g.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SPRITE, SPRITE);
  };
  switch (kind) {
    case "snow":
    case "mote":
      soft(0.35);
      break;
    case "star":
      soft(0.15);
      break;
    case "ember": {
      soft(0.2);
      // A white-hot core.
      const g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.3);
      g.addColorStop(0, "oklch(1 0.03 90 / 0.95)");
      g.addColorStop(1, "oklch(1 0.03 90 / 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SPRITE, SPRITE);
      break;
    }
    case "flake": {
      // Six arms, each with two pairs of branches.
      ctx.strokeStyle = withAlpha(color, 0.95);
      ctx.lineCap = "round";
      ctx.lineWidth = 2.6;
      ctx.shadowColor = withAlpha(color, 0.8);
      ctx.shadowBlur = 4;
      ctx.translate(c, c);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -27);
        for (const [at, len] of [[-12, 7], [-20, 5]] as const) {
          ctx.moveTo(0, at);
          ctx.lineTo(-len, at - len);
          ctx.moveTo(0, at);
          ctx.lineTo(len, at - len);
        }
        ctx.stroke();
      }
      break;
    }
    case "glint": {
      // A four-pointed sparkle with a soft centre.
      const g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.45);
      g.addColorStop(0, withAlpha(color, 0.9));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SPRITE, SPRITE);
      ctx.fillStyle = withAlpha(color, 1);
      ctx.beginPath();
      ctx.moveTo(c, 0);
      ctx.quadraticCurveTo(c, c, SPRITE, c);
      ctx.quadraticCurveTo(c, c, c, SPRITE);
      ctx.quadraticCurveTo(c, c, 0, c);
      ctx.quadraticCurveTo(c, c, c, 0);
      ctx.fill();
      break;
    }
    case "petal": {
      const g = ctx.createLinearGradient(0, 0, SPRITE, SPRITE);
      g.addColorStop(0, withAlpha(color, 1));
      g.addColorStop(1, "oklch(0.97 0.02 20 / 0.95)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(c, 4);
      ctx.bezierCurveTo(SPRITE - 2, 14, SPRITE - 10, SPRITE - 8, c, SPRITE - 4);
      ctx.bezierCurveTo(10, SPRITE - 8, 2, 14, c, 4);
      ctx.fill();
      // The notch at the tip.
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(c, 2, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "feather": {
      // A long vane, wider at the top, on a curved quill; its colour fades from white at the tip.
      ctx.translate(c, c);
      ctx.rotate(-0.35);
      const g = ctx.createLinearGradient(0, -28, 0, 28);
      g.addColorStop(0, "oklch(1 0 0 / 0.97)");
      g.addColorStop(1, withAlpha(color, 0.8));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -29);
      ctx.bezierCurveTo(11, -22, 11, 6, 2, 22);
      ctx.lineTo(-1, 22);
      ctx.bezierCurveTo(-10, 4, -9, -20, 0, -29);
      ctx.fill();
      // Notches in the vane, cut out.
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = 1.4;
      for (const [y, side] of [[-6, 1], [4, -1], [11, 1]] as const) {
        ctx.beginPath();
        ctx.moveTo(side * 1, y);
        ctx.lineTo(side * 11, y - 7);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
      // The quill.
      ctx.strokeStyle = withAlpha(color, 0.9);
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.quadraticCurveTo(2, 0, 1, 30);
      ctx.stroke();
      break;
    }
    case "crystal": {
      // A slender hexagonal ice crystal: a lit left facet, a shaded right one, a bright ridge between them.
      const top = 2;
      const bottom = SPRITE - 2;
      const half = 9;
      const shoulder = 14;
      const left = ctx.createLinearGradient(c - half, 0, c, 0);
      left.addColorStop(0, "oklch(1 0 0 / 0.9)");
      left.addColorStop(1, withAlpha(color, 0.75));
      ctx.fillStyle = left;
      ctx.beginPath();
      ctx.moveTo(c, top);
      ctx.lineTo(c - half, top + shoulder);
      ctx.lineTo(c - half, bottom - shoulder);
      ctx.lineTo(c, bottom);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = withAlpha(color, 0.45);
      ctx.beginPath();
      ctx.moveTo(c, top);
      ctx.lineTo(c + half, top + shoulder);
      ctx.lineTo(c + half, bottom - shoulder);
      ctx.lineTo(c, bottom);
      ctx.closePath();
      ctx.fill();
      // Outline and ridge.
      ctx.strokeStyle = "oklch(1 0 0 / 0.85)";
      ctx.lineWidth = 1.2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(c, top);
      ctx.lineTo(c + half, top + shoulder);
      ctx.lineTo(c + half, bottom - shoulder);
      ctx.lineTo(c, bottom);
      ctx.lineTo(c - half, bottom - shoulder);
      ctx.lineTo(c - half, top + shoulder);
      ctx.closePath();
      ctx.moveTo(c, top);
      ctx.lineTo(c, bottom);
      ctx.stroke();
      break;
    }
    case "bubble": {
      const r = c - 3;
      const g = ctx.createRadialGradient(c, c, r * 0.6, c, c, r);
      g.addColorStop(0, withAlpha(color, 0.04));
      g.addColorStop(1, withAlpha(color, 0.35));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha(color, 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();
      // Highlight.
      ctx.strokeStyle = "oklch(1 0 0 / 0.9)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(c, c, r * 0.68, Math.PI * 1.1, Math.PI * 1.45);
      ctx.stroke();
      break;
    }
  }
  sprites.set(key, canvas);
  return canvas;
}

// ---------------------------------------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------------------------------------

/** A new particle; `initial` scatters it over the whole screen, otherwise it enters from its edge. */
function spawn(e: Emitter, w: number, h: number, initial: boolean): Particle {
  const size = rand(...e.size);
  const p: Particle = {
    x: rand(0, w),
    y: 0,
    ox: 0,
    vx: 0,
    vy: rand(...e.speed),
    size,
    alpha: rand(...e.opacity),
    rot: rand(0, Math.PI * 2),
    vr: rand(-0.6, 0.6),
    phase: rand(0, Math.PI * 2),
    freq: rand(0.3, 1.1),
    sway: rand(8, 30),
    age: 0,
    life: 1,
    sprite: sprite(e.kind, pick(e.colors)),
  };
  switch (e.kind) {
    case "snow":
    case "flake":
    case "petal":
    case "feather":
    case "crystal":
      p.y = initial ? rand(-size, h) : -size - rand(0, 40);
      p.vx = e.kind === "petal" ? p.vy * rand(0.25, 0.6) : rand(-6, 6);
      if (e.kind === "petal") {
        p.vr = rand(-1.4, 1.4);
        // Enter from the left as well as the top, since petals drift right.
        if (!initial && Math.random() < 0.3) {
          p.x = -size;
          p.y = rand(0, h * 0.6);
        }
      }
      if (e.kind === "feather") {
        // Feathers rock gently from side to side rather than spin.
        p.vr = rand(0.6, 1.2);
        p.sway = rand(20, 45);
        p.freq = rand(0.25, 0.6);
      }
      break;
    case "bubble":
      p.y = initial ? rand(0, h + size) : h + size + rand(0, 40);
      p.sway = rand(4, 14);
      p.freq = rand(0.8, 2);
      break;
    case "ember":
      p.y = initial ? rand(h * 0.3, h) : h + rand(0, 30);
      p.life = rand(4, 9);
      p.age = initial ? rand(0, p.life) : 0;
      p.vx = rand(-12, 12);
      break;
    case "star":
      p.y = rand(0, h);
      p.freq = rand(0.4, 1.6);
      break;
    case "glint":
      p.y = rand(0, h);
      p.life = rand(2.5, 5);
      p.age = initial ? rand(0, p.life) : 0;
      p.vr = rand(-0.3, 0.3);
      break;
    case "mote":
      p.y = rand(0, h);
      p.vx = rand(-1, 1) * p.vy;
      p.vy = rand(-1, 1) * p.vy;
      break;
    case "meteor":
      // Waits off screen, then streaks (step gives it a position and velocity when it starts).
      p.age = -rand(initial ? 2 : 6, 14);
      p.life = rand(0.7, 1.2);
      p.vx = p.vy = 0;
      break;
  }
  p.ox = p.x;
  return p;
}

/** Moves one particle by `dt` seconds; false when it has left and should be replaced. */
function step(e: Emitter, p: Particle, dt: number, t: number, w: number, h: number): boolean {
  switch (e.kind) {
    case "snow":
    case "flake":
    case "petal":
    case "feather":
    case "crystal":
      p.y += p.vy * dt;
      p.ox += p.vx * dt;
      p.x = p.ox + Math.sin(t * p.freq + p.phase) * p.sway;
      // A feather tilts with its sway, like a pendulum; the others spin.
      if (e.kind === "feather") p.rot = Math.cos(t * p.freq + p.phase) * 0.6 * p.vr;
      else p.rot += p.vr * dt;
      return p.y < h + p.size && p.x < w + p.size * 2;
    case "bubble":
      p.y -= p.vy * dt;
      p.x = p.ox + Math.sin(t * p.freq + p.phase) * p.sway;
      return p.y > -p.size;
    case "ember":
      p.age += dt;
      p.y -= p.vy * dt;
      p.vx += rand(-40, 40) * dt;
      p.ox += p.vx * dt;
      p.x = p.ox + Math.sin(t * p.freq * 2 + p.phase) * 6;
      return p.age < p.life && p.y > -p.size;
    case "glint":
      p.age += dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      return p.age < p.life;
    case "mote":
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -p.size) p.x = w + p.size;
      if (p.x > w + p.size) p.x = -p.size;
      if (p.y < -p.size) p.y = h + p.size;
      if (p.y > h + p.size) p.y = -p.size;
      return true;
    case "meteor":
      p.age += dt;
      if (p.age > 0 && p.vx === 0 && p.vy === 0) {
        // Starts a streak: from the upper part of the screen, down and to the left.
        p.x = rand(w * 0.3, w * 1.05);
        p.y = rand(-20, h * 0.35);
        const angle = rand(0.55, 0.85) * Math.PI;
        const speed = rand(...e.speed);
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
      }
      if (p.age > 0) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      return p.age < p.life;
    case "star":
      return true;
  }
}

function draw(ctx: CanvasRenderingContext2D, e: Emitter, p: Particle, t: number) {
  let alpha = p.alpha;
  switch (e.kind) {
    case "star":
      alpha *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * p.freq + p.phase));
      break;
    case "ember": {
      const left = 1 - p.age / p.life;
      alpha *= Math.min(1, p.age * 2) * left * (0.75 + 0.25 * Math.sin(t * 18 + p.phase));
      break;
    }
    case "glint":
      alpha *= Math.sin((Math.PI * p.age) / p.life);
      break;
    case "meteor": {
      if (p.age <= 0) return;
      const progress = p.age / p.life;
      const fade = Math.sin(Math.PI * progress) * p.alpha;
      const speed = Math.hypot(p.vx, p.vy);
      const tail = 140;
      const tx = p.x - (p.vx / speed) * tail;
      const ty = p.y - (p.vy / speed) * tail;
      const g = ctx.createLinearGradient(p.x, p.y, tx, ty);
      const color = e.colors[0];
      g.addColorStop(0, withAlpha(color, fade));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.globalAlpha = 1;
      ctx.strokeStyle = g;
      ctx.lineWidth = p.size;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      return;
    }
  }
  if (!p.sprite || alpha <= 0.005) return;
  ctx.globalAlpha = Math.min(1, alpha);
  const s = e.kind === "ember" ? p.size * (0.5 + 0.5 * (1 - p.age / p.life)) : p.size;
  if (e.kind === "flake" || e.kind === "petal" || e.kind === "glint" || e.kind === "feather" || e.kind === "crystal") {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    // Petals tumble: their apparent width follows a slow flip.
    if (e.kind === "petal") ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(t * p.freq * 1.5 + p.phase)));
    ctx.drawImage(p.sprite, -s / 2, -s / 2, s, s);
    ctx.restore();
  } else {
    ctx.drawImage(p.sprite, p.x - s / 2, p.y - s / 2, s, s);
  }
}

// ---------------------------------------------------------------------------------------------------------
// The layer
// ---------------------------------------------------------------------------------------------------------

/** A fixed, click-through canvas running `emitters` (pass a stable array: a change restarts it). */
export function AmbientParticles({ emitters, className }: { emitters: readonly Emitter[]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    const pools: Particle[][] = emitters.map(() => []);
    // Share of each emitter's particles drawn; lowered when frames run late.
    let quality = 1;
    let late = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      emitters.forEach((e, i) => {
        const pool = pools[i];
        const target = Math.round(Math.min(e.max, (e.density * w * h) / 100_000) * quality);
        // Fixed-position kinds are re-scattered over the new size.
        if (e.kind === "star" || e.kind === "mote") pool.length = 0;
        while (pool.length < target) pool.push(spawn(e, w, h, true));
        pool.length = target;
      });
    };

    let raf = 0;
    let last = performance.now();
    let t = 0;
    const frame = (now: number) => {
      const elapsed = (now - last) / 1000;
      const dt = Math.min(0.05, elapsed);
      last = now;
      // Frames keep running late: the page is struggling, so draw fewer particles.
      // (One long hitch, such as a page load, counts as one late frame, not seconds of them.)
      late = elapsed > LATE_FRAME ? late + Math.min(elapsed, 0.1) : Math.max(0, late - elapsed / 2);
      if (late > LATE_BUDGET && quality > QUALITY_FLOOR) {
        quality = Math.max(QUALITY_FLOOR, quality / 2);
        late = 0;
        resize();
      }
      t += dt;
      ctx.clearRect(0, 0, w, h);
      emitters.forEach((e, i) => {
        const pool = pools[i];
        for (let j = 0; j < pool.length; j++) {
          if (!step(e, pool[j], dt, t, w, h)) pool[j] = spawn(e, w, h, false);
          draw(ctx, e, pool[j], t);
        }
      });
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [emitters]);

  return <canvas ref={ref} aria-hidden className={cn("pointer-events-none fixed inset-0 h-dvh w-dvw", className)} />;
}
