import { LOOKS, spots, type Dots } from './clouds';
import { inPoly, type Point } from './geometry';
import type { Random } from './random';

export const W = 1600;
export const H = 900;
/** Dots in play. */
export const COUNT = 28;
/** Length of a round, in seconds. */
export const ROUND = 60;
/** Longest line, in units. */
export const INK = 2600;
/** Longest drawing time, in seconds. */
export const DRAW_T = 6;

/** Units per second in each phase of the round. */
const SPEED = [28, 34, 45] as const;
/** New clouds keep this distance from others when there is room. */
const GAP = 230;
/** Clouds closer than this push each other away. */
const REACH = 260;

export const phase = (t: number): 0 | 1 | 2 => (t < 20 ? 0 : t < 40 ? 1 : 2);

interface Mover extends Point {
  /** Velocity. */
  vx: number;
  vy: number;
  /** Heading. */
  a: number;
  /** Bobbing angle and its speed. */
  rot: number;
  w: number;
}

export interface Cloud extends Mover {
  /** Number of dots. */
  n: Dots;
  look: number;
  /** 0 when it appears, 1 when fully grown. */
  born: number;
}

/** The moving part of a storm cloud. */
export type Spike = Mover;

export interface Dot extends Point {
  g: Cloud;
}

export interface Catch {
  got: Dot[];
  sum: number;
  bad: boolean;
}

export class World {
  t = 0;
  groups: Cloud[] = [];
  dots: Dot[] = [];
  spikes: Spike[] = [];
  /** Countdowns until caught dots are replaced. */
  pending: { t: number }[] = [];
  /** 1 at full speed, 0.06 while drawing, eased in between. */
  flow = 1;
  private readonly r: Random;

  constructor(rnd: Random = Math.random) {
    this.r = rnd;
    while (this.dots.length < COUNT) this.addGroup(false);
  }

  /** Dots of the next cloud. */
  size(): Dots {
    const m = COUNT - this.dots.length;
    const ones = this.groups.filter((g) => g.n === 1).length;
    if (m === 1) return 1;
    // At most two 1-dot clouds, and never leave exactly one dot over.
    const ok = ([1, 2, 3, 4] as const).filter((n) => n <= m && m - n !== 1 && (n > 1 || ones < 2));
    // Without 3-dot clouds the sum is mostly even and 9 is out of reach.
    if (ok.includes(3) && this.groups.filter((g) => g.n === 3).length < 2) return 3;
    return ok[Math.floor(this.r() * ok.length)]!;
  }

  addAt(x: number, y: number, n: Dots, born = 1): void {
    const r = this.r;
    const used = this.groups.filter((g) => g.n === n).map((g) => g.look);
    let look: number;
    do look = Math.floor(r() * LOOKS);
    while (used.includes(look));
    const g: Cloud = {
      x, y, n, look, born, vx: 0, vy: 0,
      a: r() * Math.PI * 2, rot: r() * Math.PI * 2, w: 1 + r() * 0.6,
    };
    this.groups.push(g);
    for (let i = 0; i < n; i++) this.dots.push({ g, ...this.slot(g, i) });
  }

  addGroup(growing: boolean): void {
    const r = this.r;
    let x: number;
    let y: number;
    let k = 0;
    do {
      x = 130 + r() * (W - 260);
      y = 170 + r() * (H - 300);
    } while (k++ < 60 && this.groups.some((g) => Math.hypot(g.x - x, g.y - y) < GAP));
    this.addAt(x, y, this.size(), growing ? 0 : 1);
  }

  /** Position of dot `i`. Clouds do not turn, they only bob up and down. */
  private slot(g: Cloud, i: number): Point {
    const [x, y] = spots(g.n, g.look)[i]!;
    return { x: g.x + x, y: g.y + y + 3 * Math.sin(g.rot) };
  }

  private setPhase(k: number): void {
    const r = this.r;
    while (this.spikes.length < (k === 2 ? 2 : 0))
      this.spikes.push({
        vx: 0, vy: 0, rot: r() * 6, w: 1,
        x: 200 + r() * (W - 400), y: 200 + r() * (H - 400), a: r() * 6.28,
      });
  }

  private sync(): void {
    for (const g of this.groups) {
      let i = 0;
      for (const d of this.dots) if (d.g === g) Object.assign(d, this.slot(g, i++));
    }
  }

  /** Bob in place, without drifting (title and practice). */
  bob(dt: number): void {
    for (const g of this.groups) g.rot += g.w * dt;
    this.sync();
  }

  /** Forces only change the wanted velocity; the real one eases towards it, so clouds never jerk. */
  step(dt: number, slow = false): void {
    const k = phase(this.t);
    // Storms never appear under a loop in progress or during the count.
    if (!slow) this.setPhase(k);
    this.flow += ((slow ? 0.06 : 1) - this.flow) * (1 - Math.exp(-9 * dt));
    const q = this.flow;
    const ease = 1 - Math.exp(-2.5 * dt);
    // tx and ty are the wanted velocity.
    const all = [...this.groups, ...this.spikes].map((o) => ({ o, tx: 0, ty: 0 }));

    for (const m of all) {
      const o = m.o;
      o.a += 0.35 * Math.sin(o.rot * 0.6) * dt * q;
      const v = SPEED[k] * ('n' in o ? 1 : 0.7);
      m.tx = Math.cos(o.a) * v;
      m.ty = Math.sin(o.a) * v;
      // Steer gently back inside near an edge.
      const ex = Math.max(0, 1 - (o.x - 125) / 90) - Math.max(0, 1 - (W - 125 - o.x) / 90);
      const ey = Math.max(0, 1 - (o.y - 165) / 70) - Math.max(0, 1 - (H - 85 - o.y) / 70);
      if (ex || ey) {
        m.tx += ex * 260;
        m.ty += ey * 260;
        const to = Math.atan2(ey || Math.sin(o.a), ex || Math.cos(o.a));
        o.a += Math.sin(to - o.a) * 2 * dt * q;
      }
    }
    // The closer two clouds are, the harder they push; at REACH the force is 0.
    all.forEach((a, i) => {
      for (const b of all.slice(0, i)) {
        const x = a.o.x - b.o.x;
        const y = a.o.y - b.o.y;
        const d = Math.hypot(x, y) || 1;
        if (d < REACH) {
          const f = (240 * (1 - d / REACH)) / d;
          a.tx += x * f;
          a.ty += y * f;
          b.tx -= x * f;
          b.ty -= y * f;
        }
      }
    });
    for (const { o, tx, ty } of all) {
      o.vx += (tx - o.vx) * ease;
      o.vy += (ty - o.vy) * ease;
      o.x = Math.max(125, Math.min(W - 125, o.x + o.vx * dt * q));
      o.y = Math.max(165, Math.min(H - 85, o.y + o.vy * dt * q));
      o.rot += o.w * dt * q;
    }
    for (const g of this.groups) g.born = Math.min(1, g.born + dt * 3);
    this.sync();
    // No new clouds while the player is drawing.
    if (!slow)
      this.pending = this.pending.filter((p) => {
        if ((p.t -= dt) > 0) return true;
        this.fill();
        return false;
      });
  }

  private fill(): void {
    while (this.dots.length < COUNT) this.addGroup(true);
  }

  /** What a loop would catch: a cloud counts when its centre is inside. */
  take(poly: readonly Point[]): Catch {
    const got = this.dots.filter((d) => inPoly(poly, d.g.x, d.g.y));
    return { got, sum: got.length, bad: this.spikes.some((s) => inPoly(poly, s.x, s.y)) };
  }

  remove(got: readonly Dot[]): void {
    this.dots = this.dots.filter((d) => !got.includes(d));
    this.groups = this.groups.filter((g) => this.dots.some((d) => d.g === g));
    this.pending.push({ t: 0.25 });
  }
}

/** The fixed practice board: 4 + 3 + 2 sit inside the guide loop. */
export function guideWorld(rnd?: Random): World {
  const w = new World(rnd);
  w.groups = [];
  w.dots = [];
  const layout: [number, number, Dots][] = [
    [640, 400, 4], [860, 360, 3], [780, 580, 2], [250, 300, 4], [260, 680, 3],
    [1330, 280, 2], [1320, 660, 4], [1100, 810, 3], [520, 790, 2], [395, 500, 1],
  ];
  for (const [x, y, n] of layout) w.addAt(x, y, n);
  return w;
}

/** The dashed practice loop. */
export const GUIDE: readonly Point[] = Array.from({ length: 61 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 30;
  return { x: 760 + 270 * Math.cos(a), y: 450 + 240 * Math.sin(a) };
});
