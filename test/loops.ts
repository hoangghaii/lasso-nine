/** Finds loops around sets of clouds, as reference/check-v3.mjs does. */
import type { Point } from '../src/core/geometry';

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function hull(q: Point[]): Point[] {
  const sorted = [...q].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (r: Point[]) => {
    const o: Point[] = [];
    for (const c of r) {
      for (;;) {
        const p = o.at(-1);
        const q2 = o.at(-2);
        if (!p || !q2 || (p.x - q2.x) * (c.y - q2.y) - (p.y - q2.y) * (c.x - q2.x) > 0) break;
        o.pop();
      }
      o.push(c);
    }
    o.pop();
    return o;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}
export const perimeter = (h: Point[]) => h.reduce((s, a, i) => s + dist(a, h[(i + 1) % h.length]!), 0);

/** Every set of `n` clouds whose dots add up to `sum`. */
export function combos<T extends { n: number }>(a: readonly T[], n: number, sum: number): T[][] {
  if (n === 0) return sum === 0 ? [[]] : [];
  return a.flatMap((g, i) =>
    g.n > sum ? [] : combos(a.slice(i + 1), n - 1, sum - g.n).map((z) => [g, ...z]),
  );
}

/** A loop around the cloud centres, `m` units wider. */
export const grow = (h: Point[], m: number) =>
  hull(
    h.flatMap((z) =>
      Array.from({ length: 12 }, (_, i) => ({
        x: z.x + m * Math.cos((i * Math.PI) / 6),
        y: z.y + m * Math.sin((i * Math.PI) / 6),
      })),
    ),
  );
