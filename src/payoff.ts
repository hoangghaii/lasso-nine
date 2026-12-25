/** The moment after an exact 9: rings leave the loop, sparks fly, the 9 jumps. It grows with the streak. */
import type { Point } from './core/geometry';
import { W } from './core/world';
import { RESULT_T, type Reveal } from './game';

export const RING = '#7dffb0';
export const SPARK = '#ffe45c';

/** Everything has faded this long after the result. */
const LIFE = RESULT_T - 0.05;
/** Corners with the score, the streak and the clock: no sparks there. */
const inCorner = ({ x, y }: Point) => (x < 330 && y < 150) || (x > W - 190 && y < 100);

const level = (r: Reveal) => Math.max(1, r.streak);
const age = (r: Reveal) => r.t - r.done;
const out = (x: number) => 1 - (1 - x) ** 3;
const alpha = (a: number) => Math.round(255 * Math.max(0, Math.min(1, a))).toString(16).padStart(2, '0');
/** A fixed scatter from 0 to 1: the same every time, and it leaves the game's randomness alone. */
const scatter = (i: number) => (i * 0.618034) % 1;

/** Height of the 9: from the frozen 8 up to a peak, then settled. */
export function nineSize(r: Reveal): number {
  const rest = 290 + 24 * level(r);
  const t = age(r);
  const bounce = Math.exp(-7 * t) * Math.sin(Math.min(Math.PI, t * 14));
  return 300 + (rest - 300) * out(Math.min(1, t / 0.15)) + (90 + 34 * level(r)) * bounce;
}

export const wordSize = (r: Reveal): number => 84 + 7 * level(r);

export function drawPayoff(g: CanvasRenderingContext2D, r: Reveal): void {
  const n = level(r);
  const t = age(r);
  const c = {
    x: r.poly.reduce((s, p) => s + p.x, 0) / r.poly.length,
    y: r.poly.reduce((s, p) => s + p.y, 0) / r.poly.length,
  };
  const radius = r.poly.reduce((s, p) => s + Math.hypot(p.x - c.x, p.y - c.y), 0) / r.poly.length;
  g.lineJoin = g.lineCap = 'round';

  // One ring per streak level, each a wider copy of the player's own loop.
  for (let i = 0; i < n; i++) {
    const k = (t - 0.07 * i) / (LIFE - 0.07 * (n - 1));
    if (k <= 0 || k >= 1) continue;
    const s = 1 + ((90 + 26 * n) * out(k)) / radius;
    g.beginPath();
    for (const p of r.poly) g.lineTo(c.x + (p.x - c.x) * s, c.y + (p.y - c.y) * s);
    g.closePath();
    g.strokeStyle = RING + alpha(0.9 * (1 - k));
    g.lineWidth = 4 + (12 + 2 * n) * (1 - k);
    g.stroke();
  }

  const k = t / LIFE;
  if (k >= 1) return;
  const count = 8 + 8 * n;
  g.beginPath();
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5 * scatter(i)) * 2 * Math.PI) / count;
    const far = radius + 20 + (150 + 50 * n) * (0.55 + 0.45 * scatter(i * 3 + 1)) * out(k);
    const near = far - (30 + 9 * n) * (1 - k);
    const tip = { x: c.x + far * Math.cos(a), y: c.y + far * Math.sin(a) };
    if (inCorner(tip)) continue;
    g.moveTo(c.x + near * Math.cos(a), c.y + near * Math.sin(a));
    g.lineTo(tip.x, tip.y);
  }
  g.strokeStyle = SPARK + alpha(1.6 * (1 - k));
  g.lineWidth = 7 + 2 * n;
  g.stroke();
}
