import { describe, expect, it } from 'vitest';
import { CANDIDATES, MIN_GAP, OpeningSearch, shortestNine } from '../src/core/opening';
import { prng } from '../src/core/random';
import { COUNT, INK, World } from '../src/core/world';
import { combos, dist, grow, perimeter } from './loops';

/** The same measure built from the reference script's helpers, so the search does not check itself. */
function measure(w: World): number {
  const lengths = [3, 4].flatMap((size) =>
    combos(w.groups, size, 9).flatMap((set) => {
      const loop = grow(set, 60);
      const { sum, bad } = w.take(loop);
      return sum === 9 && !bad && perimeter(loop) < INK ? [perimeter(loop)] : [];
    }),
  );
  return Math.min(...lengths);
}
/** Distance between the two closest cloud centres. */
const closest = (w: World) =>
  Math.min(...w.groups.flatMap((a, i) => w.groups.slice(0, i).map((b) => dist(a, b))));
const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2;
};
const SEEDS = Array.from({ length: 200 }, (_, i) => 1000 + i);

describe('opening board', () => {
  it('200 boards: 9 is always there, clouds are 200 apart, the shortest loop is at least 15% shorter than on random boards', () => {
    const random = SEEDS.map((seed) => measure(new World(prng(seed))));
    const opening = SEEDS.map((seed) => {
      const search = new OpeningSearch(prng(seed));
      for (let i = 0; i < CANDIDATES; i++) search.search();
      const w = search.take();
      expect(w.dots.length).toBe(COUNT);
      expect(w.t).toBe(0);
      expect(closest(w)).toBeGreaterThanOrEqual(200);
      return measure(w);
    });
    expect(opening.every(Number.isFinite)).toBe(true);
    expect(median(opening)).toBeLessThanOrEqual(0.85 * median(random));
  });

  it('measures loops as the reference script does', () => {
    for (const seed of SEEDS) {
      const w = new World(prng(seed));
      const expected = measure(w);
      if (Number.isFinite(expected)) expect(shortestNine(w)).toBeCloseTo(expected, 6);
      else expect(shortestNine(w)).toBe(Infinity);
    }
  });

  it('builds one board per call and stops at 200', () => {
    expect(CANDIDATES).toBe(200);
    const search = new OpeningSearch(prng(1));
    for (let i = 1; i <= CANDIDATES + 20; i++) {
      search.search();
      expect(search.tried).toBe(Math.min(i, CANDIDATES));
    }
    const board = search.take();
    expect(search.take()).toBe(board);
    expect(search.tried).toBe(CANDIDATES);
  });

  it('taken early: the best board so far, or more boards until one has a 9 and room between clouds', () => {
    const good = (w: World) => Number.isFinite(measure(w)) && closest(w) >= MIN_GAP;
    const firstSeed = (fits: (w: World) => boolean) => {
      let seed = 1000;
      while (!fits(new World(prng(seed)))) seed++;
      return seed;
    };
    // A first board without any loop for 9, and one that has a loop but is crowded.
    for (const seed of [
      firstSeed((w) => !Number.isFinite(measure(w))),
      firstSeed((w) => Number.isFinite(measure(w)) && closest(w) < MIN_GAP),
    ])
      for (const searched of [0, 1]) {
        const search = new OpeningSearch(prng(seed));
        for (let i = 0; i < searched; i++) search.search();
        expect(good(search.take())).toBe(true);
        expect(search.tried).toBeGreaterThan(1);
      }

    const rnd = prng(5);
    const boards = Array.from({ length: 5 }, () => new World(rnd));
    const early = new OpeningSearch(prng(5));
    for (let i = 0; i < 5; i++) early.search();
    expect(measure(early.take())).toBeCloseTo(Math.min(...boards.filter(good).map(measure)), 6);
    expect(early.tried).toBe(5);
  });
});
