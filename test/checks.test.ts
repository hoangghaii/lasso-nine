/** Every check of reference/check-v3.mjs, with the same limits, run against the new core. */
import { describe, expect, it } from 'vitest';
import { body, DOT_RADIUS, gaps, inCloud, LOOKS, spots, type Dots } from '../src/core/clouds';
import { area, inPoly, selfLoop, type Point } from '../src/core/geometry';
import { ranking } from '../src/core/ranking';
import { judge, revealPlan } from '../src/core/scoring';
import { COUNT, GUIDE, guideWorld, H, INK, W, World, type Cloud } from '../src/core/world';
import { combos, dist, grow, perimeter } from './loops';

const points = (list: [number, number][]): Point[] => list.map(([x, y]) => ({ x, y }));
const nines = (w: World) => [3, 4].flatMap((m) => combos(w.groups, m, 9));

/** The generator of the reference script, seeded per test so tests do not depend on each other. */
function random(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function segmentDistance(p: Point, a: Point, b: Point): number {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
  return Math.hypot(p.x - a.x - t * x, p.y - a.y - t * y);
}

/** Can a bent loop follow the shortest tree between the clouds, 55 units wide, and touch nothing else? */
function bend(w: World, z: Cloud[]): boolean {
  const inside = [z[0]!];
  const out = z.slice(1);
  const edges: [Point, Point][] = [];
  let length = 0;
  while (out.length) {
    let best = { d: 1e9, p: inside[0]!, q: out[0]! };
    for (const p of inside) for (const q of out) if (dist(p, q) < best.d) best = { d: dist(p, q), p, q };
    length += best.d;
    edges.push([best.p, best.q]);
    inside.push(best.q);
    out.splice(out.indexOf(best.q), 1);
  }
  return (
    2 * length + 2 * Math.PI * 55 < INK &&
    [...w.groups.filter((g) => !z.includes(g)), ...w.spikes].every((p) =>
      edges.every(([a, b]) => segmentDistance(p, a, b) > 55),
    )
  );
}

const SHAPES = ([1, 2, 3, 4] as const).flatMap((n) =>
  Array.from({ length: LOOKS }, (_, v): [Dots, number] => [n, v]),
);
const edges = (n: Dots, v: number) => {
  const { puffs } = body(n, v);
  return [Math.min(...puffs.map(([x, , k]) => x - k)), Math.max(...puffs.map(([x, , k]) => x + k))] as const;
};

describe('geometry', () => {
  it('knows inside from outside', () => {
    const square = points([[0, 0], [100, 0], [100, 100], [0, 100]]);
    expect(inPoly(square, 50, 50)).toBe(true);
    expect(inPoly(square, 150, 50)).toBe(false);
  });

  it('closes a loop where the line crosses itself', () => {
    const p = points([[0, 50], [200, 50], [200, 200], [100, 200], [100, 0]]);
    expect(area(selfLoop(p)!)).toBe(15000);
    expect(selfLoop(p.slice(0, 4))).toBeNull();
  });
});

describe('scoring', () => {
  it('scores 9, near misses and hazards', () => {
    expect(judge({ sum: 9 }, 4)).toEqual({ pts: 4500, streak: 5, kind: 'nine' });
    expect(judge({ sum: 9 }, 5).pts).toBe(4500);
    expect(judge({ sum: 10 }, 3).pts).toBe(300);
    expect(judge({ sum: 9, bad: true }, 3).pts).toBe(0);
    expect(judge({ sum: 7 }, 3).streak).toBe(0);
  });

  it('reveals 8, 9 and 12 identically until the freeze ends', () => {
    const [p8, p9, p12] = [revealPlan(8), revealPlan(9), revealPlan(12)];
    expect(p8.times).toEqual(p9.times.slice(0, 8));
    expect(p8.times).toEqual(p12.times.slice(0, 8));
    expect(p8.done).toBe(p9.times[8]);
    expect(p9.done).toBe(p9.times[8]);
    expect(p9.done).toBeGreaterThan(1);
    expect(p9.done).toBeLessThan(1.8);
    expect(revealPlan(30).done).toBeLessThan(2.5);
  });
});

describe('board', () => {
  it('practice guide catches exactly 9', () => {
    const w = guideWorld(random());
    const t = w.take(GUIDE);
    expect(w.dots.length).toBe(COUNT);
    expect(t.sum).toBe(9);
    expect(t.bad).toBe(false);
  });

  it.each([2, 30, 50])('9 is reachable on most boards at second %i', (T) => {
    const rnd = random();
    let any = 0;
    for (let i = 0; i < 400; i++) {
      const w = new World(rnd);
      for (w.t = 0; w.t < T; w.t += 1 / 30) w.step(1 / 30);
      expect(w.dots.length).toBe(COUNT);
      expect(w.groups.every((g) => g.n >= 1 && g.n <= 4)).toBe(true);
      expect(w.groups.filter((g) => g.n === 1).length).toBeLessThanOrEqual(2);
      const sets = nines(w);
      const round = sets.some((z) => {
        const p = grow(z, 60);
        const t = w.take(p);
        return t.sum === 9 && !t.bad && perimeter(p) < INK;
      });
      if (round || sets.some((z) => bend(w, z))) any++;
    }
    expect(any / 400).toBeGreaterThan(0.98);
  });

  it('always has clouds adding up to 9 through 200 catches in a row', () => {
    const w = new World(random());
    for (let i = 0; i < 200; i++) {
      const z = nines(w)[0];
      expect(z).toBeDefined();
      w.remove(w.dots.filter((d) => z!.includes(d.g)));
      for (let j = 0; j < 60; j++) w.step(1 / 30);
      expect(w.dots.length).toBe(COUNT);
    }
  });

  it('refills only when not drawing, inside the field, rarely touching', () => {
    const rnd = random();
    let touching = 0;
    let all = 0;
    for (let i = 0; i < 200; i++) {
      const w = new World(rnd);
      const z = nines(w)[0]!;
      w.remove(w.dots.filter((d) => z.includes(d.g)));
      const left = w.dots.length;
      for (let j = 0; j < 90; j++) w.step(1 / 30, true);
      expect(w.dots.length).toBe(left);
      for (let j = 0; j < 20; j++) w.step(1 / 30);
      expect(w.dots.length).toBe(COUNT);
      for (const g of w.groups) {
        all++;
        expect(g.x >= 90 && g.x <= W - 90 && g.y >= 150 && g.y <= H - 85).toBe(true);
        if (w.groups.some((q) => q !== g && dist(q, g) < 110)) touching++;
      }
    }
    expect(touching / all).toBeLessThan(0.03);
  });

  it('drifts smoothly: velocity never jumps between frames', () => {
    const rnd = random();
    let jump = 0;
    for (let i = 0; i < 20; i++) {
      const w = new World(rnd);
      let before = new Map<Cloud, Point>();
      for (let f = 0; f < 3600; f++) {
        w.t = f / 60;
        const was = w.groups.map((g) => ({ g, x: g.x, y: g.y }));
        w.step(1 / 60, f % 300 > 200);
        const now = new Map<Cloud, Point>();
        for (const { g, x, y } of was) {
          const v = { x: (g.x - x) * 60, y: (g.y - y) * 60 };
          const p = before.get(g);
          now.set(g, v);
          if (p) jump = Math.max(jump, dist(v, p));
        }
        before = now;
      }
    }
    expect(jump).toBeLessThan(20);
  });
});

describe('cloud shapes', () => {
  it('are balanced, limited in size and all different', () => {
    const seen = new Set<string>();
    for (const [n, v] of SHAPES) {
      const b = body(n, v);
      for (const [x, y] of spots(n, v)) {
        let m = 0;
        const clear = () =>
          Array.from({ length: 72 }, (_, i) => (i * Math.PI) / 36).every((a) =>
            inCloud(b, x + (DOT_RADIUS + m) * Math.cos(a), y + (DOT_RADIUS + m) * Math.sin(a)),
          );
        while (m < 60 && clear()) m++;
        expect(m - 1).toBeGreaterThanOrEqual(10);
      }
      const [l, r, t, d] = gaps(b, n);
      expect(Math.max(Math.abs(l - r), Math.abs(t - d))).toBeLessThanOrEqual(2);
      expect(Math.max(b.base, ...b.puffs.map(([, y, k]) => k - y))).toBeLessThanOrEqual(105);
      expect(Math.max(...b.puffs.map(([x, , k]) => Math.abs(x) + k))).toBeLessThanOrEqual(125);
      b.puffs.forEach(([x, y, k], i) => {
        expect(y + k).toBeLessThanOrEqual(b.base + 0.01);
        const p = b.puffs[i - 1];
        if (p) expect(Math.hypot(x - p[0], y - p[1])).toBeLessThan(k + p[2]);
      });
      seen.add(`${n}:${b.puffs.map((p) => p.map(Math.round)).join('|')}`);
    }
    expect(seen.size).toBe(LOOKS * 4);
  });

  it('carry symmetric, centred dot formations', () => {
    for (const [n, v] of SHAPES) {
      const p = spots(n, v);
      const [l, r] = edges(n, v);
      const last = p.at(-1)!;
      const c = n === 1 ? last[0] : (last[0] + p.at(-2)![0]) / 2;
      expect(Math.abs(c - (l + r) / 2) / (r - l)).toBeLessThanOrEqual(0.1);
      if (n > 1) expect(Math.abs(last[1] - p.at(-2)![1])).toBeLessThan(0.01);
      if (n === 3) expect(Math.abs(p[0]![0] - c)).toBeLessThan(0.01);
      if (n === 4) {
        expect(Math.abs(p[0]![0] - p[2]![0])).toBeLessThan(0.01);
        expect(Math.abs(p[1]![0] - p[3]![0])).toBeLessThan(0.01);
        expect(p[0]![1]).toBe(p[1]![1]);
      }
      p.forEach((q, i) =>
        p.slice(0, i).forEach((o) => expect(Math.hypot(q[0] - o[0], q[1] - o[1])).toBeGreaterThanOrEqual(33)),
      );
    }
  });
});

describe('ranking', () => {
  it('lists today only, no zeros, earlier score first on a tie, and leaves the log alone', () => {
    const n = new Date(2027, 0, 5, 15).getTime();
    const h = 3_600_000;
    const log = [
      { id: 'a', score: 900, at: n - h },
      { id: 'b', score: 2700, at: n - 2 * h },
      { id: 'c', score: 9000, at: n - 24 * h },
      { id: 'd', score: 0, at: n },
      { id: 'e', score: 5000 },
      { id: 'f', score: 900, at: n - 3 * h },
    ];
    expect(ranking(log, n).map((r) => r.id).join('')).toBe('bfa');
    expect(log[0]!.id).toBe('a');
  });
});
