import { describe, expect, it } from 'vitest';
import { body, LOOKS, spots } from '../src/core/clouds';
import { prng } from '../src/core/random';
import { ranking } from '../src/core/ranking';
import { judge, revealPlan } from '../src/core/scoring';
import { GUIDE, guideWorld, World } from '../src/core/world';
import { loadPrototypeCore } from './prototype';

const old = loadPrototypeCore();
const SIZES = [1, 2, 3, 4] as const;

/** Everything a world holds. The prototype also parks tx/ty (scratch values of `step`) on its clouds. */
function snapshot(w: World) {
  const strip = (o: object) => {
    const { tx: _tx, ty: _ty, ...rest } = o as Record<string, unknown>;
    return rest;
  };
  return structuredClone({
    t: w.t,
    flow: w.flow,
    pending: w.pending,
    groups: w.groups.map(strip),
    spikes: w.spikes.map(strip),
    dots: w.dots.map((d) => ({ x: d.x, y: d.y, cloud: w.groups.indexOf(d.g) })),
  });
}

describe('same results as the prototype', () => {
  it.each(SIZES)('all shapes and dot positions of clouds with %i dots', (n) => {
    for (let v = 0; v < LOOKS; v++) {
      expect(body(n, v)).toEqual(old.body(n, v));
      expect(spots(n, v)).toEqual(old.spots(n, v));
    }
  });

  it('judge for sums 0-20, every streak, with and without hazard', () => {
    for (let sum = 0; sum <= 20; sum++)
      for (let streak = 0; streak <= 5; streak++)
        for (const bad of [false, true])
          expect(judge({ sum, bad }, streak)).toEqual(old.judge({ sum, bad }, streak));
  });

  it('revealPlan for 0-30 dots, with and without hazard', () => {
    for (let n = 0; n <= 30; n++)
      for (const bad of [false, true]) expect(revealPlan(n, bad)).toEqual(old.revealPlan(n, bad));
  });

  it('ranking', () => {
    const now = new Date(2027, 0, 5, 15).getTime();
    const r = prng(3);
    const log = Array.from({ length: 200 }, (_, id) => ({
      id,
      score: 300 * Math.floor(r() * 10),
      ...(id % 7 ? { at: now - Math.floor(r() * 48) * 3_600_000 } : {}),
    }));
    expect(ranking(log, now).length).toBeGreaterThan(20);
    expect(ranking(log, now)).toEqual(old.ranking(log, now));
  });

  it.each([0, 15, 35])('600 steps of a world from second %i, drawing and catching on the way', (from) => {
    const a = new World(prng(42));
    const b = new old.World(prng(42));
    a.t = b.t = from;
    expect(snapshot(a)).toEqual(snapshot(b));
    for (let i = 0; i < 600; i++) {
      const slow = i % 150 > 100;
      for (const w of [a, b]) {
        w.t += 1 / 60;
        w.step(1 / 60, slow);
        if (i % 150 === 140) w.remove(w.take(GUIDE).got);
      }
      expect(snapshot(a)).toEqual(snapshot(b));
    }
    expect(a.spikes.length).toBe(from === 35 ? 2 : 0);
  });

  it('practice board and guide', () => {
    expect(GUIDE).toEqual(old.GUIDE);
    const a = guideWorld(prng(5));
    const b = old.guideWorld(prng(5));
    for (let i = 0; i < 60; i++) {
      a.bob(1 / 60);
      b.bob(1 / 60);
    }
    expect(snapshot(a)).toEqual(snapshot(b));
  });
});
