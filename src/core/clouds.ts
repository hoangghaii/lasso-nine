import { inPoly, type Point } from './geometry';
import { prng } from './random';

/** A bump of a cloud: centre x, centre y, radius. */
export type Puff = readonly [x: number, y: number, radius: number];
export type Spot = readonly [x: number, y: number];
export type Dots = 1 | 2 | 3 | 4;

export interface Body {
  /** Bumps from left to right. */
  puffs: Puff[];
  /** Height of the flat bottom. */
  base: number;
}

export const DOT_RADIUS = 10.5;
/** Number of cloud shapes for each dot count. */
export const LOOKS = 20;
const PAD = 15;

/** Nominal dot formations, used to size a cloud around its dots. */
export const SLOTS: Record<Dots, readonly Spot[]> = {
  1: [[0, 0]],
  2: [[-24, 0], [24, 0]],
  3: [[0, -19], [-25, 19], [25, 19]],
  4: [[-22, -20], [22, -20], [-22, 20], [22, 20]],
};

/** The 20 most different shapes out of 120 candidates for each dot count. */
const SEEDS: Record<Dots, readonly number[]> = {
  1: [11, 72, 51, 115, 79, 56, 43, 89, 29, 118, 39, 68, 106, 26, 101, 90, 57, 61, 109, 78],
  2: [10, 86, 76, 13, 30, 11, 58, 84, 99, 80, 65, 14, 112, 68, 101, 40, 45, 117, 18, 0],
  3: [1, 41, 21, 9, 89, 77, 84, 17, 3, 0, 104, 87, 108, 64, 2, 97, 83, 117, 111, 14],
  4: [9, 54, 72, 17, 102, 3, 78, 48, 15, 90, 81, 46, 51, 64, 16, 86, 100, 88, 42, 22],
};

const leftOf = (puffs: readonly Puff[]) => Math.min(...puffs.map(([x, , k]) => x - k));
const rightOf = (puffs: readonly Puff[]) => Math.max(...puffs.map(([x, , k]) => x + k));
const highest = (puffs: readonly Puff[]) => puffs.reduce((a, p) => (p[1] - p[2] < a[1] - a[2] ? p : a));

/** Mean free space between the dot formation and the cloud edge: [left, right, top, bottom]. */
export function gaps({ puffs, base }: Body, n: Dots): [number, number, number, number] {
  const X = Math.max(...SLOTS[n].map((p) => p[0])) + PAD;
  const Y = Math.max(...SLOTS[n].map((p) => p[1])) + PAD;
  const N = 12;
  const out: [number, number, number, number] = [0, 0, 0, base - Y];
  for (let i = 0; i <= N; i++) {
    const y = -Y + (2 * Y * i) / N;
    const x = -X + (2 * X * i) / N;
    let l = 0;
    let r = 0;
    let t = 0;
    for (const [a, c, k] of puffs) {
      const p = k * k - (y - c) ** 2;
      const q = k * k - (x - a) ** 2;
      if (p > 0) {
        l = Math.min(l, a - Math.sqrt(p));
        r = Math.max(r, a + Math.sqrt(p));
      }
      if (q > 0) t = Math.min(t, c - Math.sqrt(q));
    }
    out[0] += (-X - l) / (N + 1);
    out[1] += (r - X) / (N + 1);
    out[2] += (-Y - t) / (N + 1);
  }
  return out;
}

/** The inside of a cloud: through the bump centres, then closed along the flat bottom. */
export function core({ puffs, base }: Body): Point[] {
  return [
    { x: puffs[0]![0], y: base },
    ...puffs.map(([x, y]) => ({ x, y })),
    { x: puffs.at(-1)![0], y: base },
  ];
}

export const inCloud = (b: Body, x: number, y: number): boolean =>
  b.puffs.some(([X, Y, k]) => Math.hypot(x - X, y - Y) <= k) || inPoly(core(b), x, y);

const bodies = new Map<string, Body>();

/**
 * Shape `v` of a cloud with `n` dots: flat bottom, round ends, uneven bumps on its back.
 * Random candidates are drawn until one passes: dots well inside, every bump clearly visible.
 */
export function body(n: Dots, v: number): Body {
  const id = `${n}-${v}`;
  let found = bodies.get(id);
  if (!found) {
    found = grow(n, prng(n * 1000 + (SEEDS[n][v] ?? v) * 37 + 5));
    bodies.set(id, found);
  }
  return found;
}

function grow(n: Dots, r: () => number): Body {
  const u = (a: number, b: number) => a + (b - a) * r();
  const big = n > 2;
  for (;;) {
    const tall = big ? u(104, 132) : n === 1 ? u(58, 72) : u(68, 92);
    const k0 = tall * u(0.3, 0.44);
    const main: Puff = [0, -tall + k0, k0];
    const wing = (side: number): Puff[] => {
      const out: Puff[] = [];
      const m = Math.floor(u(0, 3.3));
      const end = u(big ? 20 : 15, big ? 34 : 26);
      let [x, y, k] = main;
      for (let i = 0; i < m; i++) {
        const q = Math.max(10, k0 * u(0.38, 0.85));
        const nx = x + side * (k * u(0.6, 0.95) + q * u(0.25, 0.6));
        const ny = Math.min(-q, y - k + q + u(0.06, 0.3) * tall);
        out.push([nx, ny, q]);
        x = nx;
        y = ny;
        k = q;
      }
      out.push([x + side * (k * u(0.55, 0.95) + end * u(0.3, 0.6)), -end, end]);
      return out;
    };
    let b: Body = { puffs: [...wing(-1).reverse(), main, ...wing(1)], base: 0 };

    // Neighbouring bumps must overlap, but not hide each other.
    const badlySpaced = b.puffs.some((p, i, a) => {
      const q = a[i - 1];
      return !!q && (p[0] - q[0] < 8 || Math.hypot(p[0] - q[0], p[1] - q[1]) > (p[2] + q[2]) * 0.86);
    });
    if (badlySpaced) continue;

    // Every bump must show a wide enough arc on the outside.
    const hidden = b.puffs.some((p, i, a) => {
      let open = 0;
      for (let t = 0; t < 36; t++) {
        const x = p[0] + p[2] * Math.cos((t * Math.PI) / 18);
        const y = p[1] + p[2] * Math.sin((t * Math.PI) / 18);
        const covered = a.some((o, j) => j !== i && Math.hypot(x - o[0], y - o[1]) < o[2]);
        if (y < -1 && !covered && !inPoly(core(b), x, y)) open++;
      }
      return open < 5;
    });
    if (hidden) continue;

    // Centre the cloud around its dots.
    for (let i = 0; i < 40; i++) {
      const [l, q, t, d] = gaps(b, n);
      const dx = (l - q) / 2;
      const dy = (t - d) / 2;
      b = { puffs: b.puffs.map(([x, y, k]): Puff => [x + dx, y + dy, k]), base: b.base + dy };
    }
    const g = gaps(b, n);
    const half = Math.max(...b.puffs.map(([x, , k]) => Math.abs(x) + k));
    const top = Math.max(...b.puffs.map(([, y, k]) => k - y));
    const wide = rightOf(b.puffs) - leftOf(b.puffs);
    if (
      Math.abs(g[0] - g[1]) > 1 ||
      Math.abs(g[2] - g[3]) > 1 ||
      half > (n === 1 ? 74 : 118) ||
      top > 95 ||
      wide < 1.55 * (top + b.base)
    )
      continue;

    // The peak must not lean to one side, or a symmetric formation has no room.
    const lean = highest(b.puffs)[0] - (rightOf(b.puffs) + leftOf(b.puffs)) / 2;
    if (big && Math.abs(lean) > 0.13 * wide) continue;

    const tight = SLOTS[n].some(([x, y]) => {
      for (let i = 0; i < 72; i++) {
        const a = (i * Math.PI) / 36;
        if (!inCloud(b, x + (DOT_RADIUS + 12) * Math.cos(a), y + (DOT_RADIUS + 12) * Math.sin(a))) return true;
      }
      return false;
    });
    if (!tight) return b;
  }
}

const spotCache = new Map<string, Spot[]>();

/**
 * Dot positions for one cloud shape: always a symmetric formation (row, isosceles triangle, rectangle),
 * centred on the cloud and scaled to it. Only a lopsided cloud shifts it towards the peak or shrinks it,
 * just enough to keep dots at least 10 units from the edge.
 */
export function spots(n: Dots, v: number): Spot[] {
  const id = `${n}-${v}`;
  let found = spotCache.get(id);
  if (!found) {
    found = place(n, v);
    spotCache.set(id, found);
  }
  return found;
}

function place(n: Dots, v: number): Spot[] {
  const b = body(n, v);
  const l = leftOf(b.puffs);
  const r = rightOf(b.puffs);
  const top = highest(b.puffs);
  const w = r - l;
  const h = b.base - top[1] + top[2];
  const mid = (l + r) / 2;

  const form = (c: number, s: number, e: number, d: number): Spot[] => {
    const lo = b.base - (0.29 + d) * h;
    const hi = lo - 0.35 * e * h;
    const y = b.base - (0.42 + d) * h;
    if (n === 1) return [[c, y]];
    if (n === 2) return [[c - 0.23 * w * s, y], [c + 0.23 * w * s, y]];
    if (n === 3) return [[c, hi], [c - 0.22 * w * s, lo], [c + 0.22 * w * s, lo]];
    return [[c - 0.16 * w * s, hi], [c + 0.16 * w * s, hi], [c - 0.16 * w * s, lo], [c + 0.16 * w * s, lo]];
  };
  const inside = (p: Spot[], m: number) =>
    p.every(([x, y]) => {
      for (let i = 0; i < 48; i++) {
        const a = (i * Math.PI) / 24;
        if (!inCloud(b, x + (DOT_RADIUS + m) * Math.cos(a), y + (DOT_RADIUS + m) * Math.sin(a))) return false;
      }
      return true;
    });
  const apart = (p: Spot[]) =>
    p.every((q, i) => p.every((o, j) => j >= i || Math.hypot(q[0] - o[0], q[1] - o[1]) >= 34));

  let best: { cost: number; p: Spot[] } | null = null;
  for (const m of [13, 12, 11, 10]) {
    if (best) break;
    for (const d of [0, -0.03, 0.03, -0.06, 0.06])
      for (let t = 0; t <= 1; t += 0.05)
        for (let s = 1; s >= 0.6; s -= 0.04)
          for (let e = 1; e >= 0.7; e -= 0.1) {
            const cost =
              (3 * t * Math.abs(top[0] - mid)) / w + (1 - s) * 0.8 + (1 - e) * 0.6 + Math.abs(d) * 2;
            if (best && cost >= best.cost) continue;
            const p = form(mid + (top[0] - mid) * t, s, e, d);
            if (inside(p, m) && apart(p)) best = { cost, p };
          }
  }
  if (!best) throw new Error(`cannot place dots on cloud ${n}-${v}`);
  return best.p;
}
