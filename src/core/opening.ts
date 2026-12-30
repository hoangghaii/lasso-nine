/** The first board of a real round: the easiest of up to 200 random boards without crowded clouds. The Last Loop uses 10. */
import { inPoly, type Point } from './geometry';
import type { Random } from './random';
import { INK, World, type Cloud } from './world';

/** Boards to choose from. */
export const CANDIDATES = 200;
/** Cloud centres on an opening board are at least this far apart. */
export const MIN_GAP = 200;
/** Seconds the new board takes to replace the old one. The clock starts after that. */
export const ENTER_T = 0.5;
/** A loop runs this far outside the cloud centres. */
const MARGIN = 60;
const TARGET = 9;

const RIM: readonly Point[] = Array.from({ length: 12 }, (_, i) => ({
  x: MARGIN * Math.cos((i * Math.PI) / 6),
  y: MARGIN * Math.sin((i * Math.PI) / 6),
}));

function hull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: readonly Point[]) => {
    const out: Point[] = [];
    for (const c of list) {
      for (;;) {
        const p = out.at(-1);
        const q = out.at(-2);
        if (!p || !q || (p.x - q.x) * (c.y - q.y) - (p.y - q.y) * (c.x - q.x) > 0) break;
        out.pop();
      }
      out.push(c);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

const perimeter = (p: readonly Point[]) =>
  p.reduce((sum, a, i) => {
    const b = p[(i + 1) % p.length]!;
    return sum + Math.hypot(a.x - b.x, a.y - b.y);
  }, 0);

/** Every set of `size` clouds whose dots add up to `sum`. */
function sets(clouds: readonly Cloud[], size: number, sum: number): Cloud[][] {
  if (size === 0) return sum === 0 ? [[]] : [];
  return clouds.flatMap((c, i) =>
    c.n > sum ? [] : sets(clouds.slice(i + 1), size - 1, sum - c.n).map((rest) => [c, ...rest]),
  );
}

/** Length of the shortest round loop that catches exactly 9 with 3 or 4 clouds; Infinity without one. */
export function shortestNine(world: World): number {
  let best = Infinity;
  for (const size of [3, 4])
    for (const set of sets(world.groups, size, TARGET)) {
      // A loop is at least twice as long as the distance between any two clouds in it.
      if (set.some((a, i) => set.slice(0, i).some((b) => 2 * Math.hypot(a.x - b.x, a.y - b.y) >= Math.min(best, INK)))) continue;
      const loop = hull(set.flatMap((c) => RIM.map((r) => ({ x: c.x + r.x, y: c.y + r.y }))));
      const length = perimeter(loop);
      if (length >= INK || length >= best) continue;
      const { sum, bad } = world.take(loop);
      if (sum === TARGET && !bad && set.every((c) => inPoly(loop, c.x, c.y))) best = length;
    }
  return best;
}

const crowded = ({ groups }: World): boolean =>
  groups.some((a, i) => groups.slice(0, i).some((b) => Math.hypot(a.x - b.x, a.y - b.y) < MIN_GAP));

/** Looks for one player's board, one candidate per call, so no frame has to wait for it. */
export class OpeningSearch {
  tried = 0;
  private best: World | null = null;
  private length = Infinity;

  constructor(private readonly rnd: Random = Math.random, private readonly candidates = CANDIDATES) {}

  /** Try one more board, unless there were enough and one of them qualified. */
  search(): void {
    if (this.tried < this.candidates || !this.best) this.tryOne();
  }

  /** The best board so far. It always has a loop for 9 and is never crowded, even when nothing was searched yet. */
  take(): World {
    while (!this.best) this.tryOne();
    return this.best;
  }

  private tryOne(): void {
    this.tried++;
    const world = new World(this.rnd);
    if (crowded(world)) return;
    const length = shortestNine(world);
    if (length < this.length) {
      this.length = length;
      this.best = world;
    }
  }
}
