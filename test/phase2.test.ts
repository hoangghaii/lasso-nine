/** What Phase 2 changed on purpose, played with the real game in the fake browser. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { inPoly, type Point } from '../src/core/geometry';
import { prng } from '../src/core/random';
import { GUIDE, World } from '../src/core/world';
import type { Game } from '../src/game';
import { FakeBrowser, type Paint } from './fake-browser';

const NOON = new Date(2027, 0, 5, 12).getTime();
const TICK = 1 / 60;
const STORM = '#2a3350';

let b: FakeBrowser;
let game: Game;

/** The game as main.ts starts it, but with the Game object within reach. */
async function open(storage = new Map<string, string>()): Promise<void> {
  b = new FakeBrowser(html, storage, NOON);
  vi.resetModules();
  const { createPainter } = await import('../src/draw');
  const { Game } = await import('../src/game');
  const { bindKeys, bindPointer } = await import('../src/input');
  const { bindScreens } = await import('../src/screens');
  const { Sound } = await import('../src/sound');
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const painter = createPainter(canvas);
  game = new Game(new Sound());
  bindPointer(canvas, game);
  bindScreens(game);
  bindKeys(game);
  const frame = () => {
    game.update(TICK);
    painter.draw(game);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
afterEach(() => b.close());

const texts = () => b.frame.filter((p) => p.op === 'text').map((p) => (p.what as [string])[0]);
const storms = () => b.frame.filter((p) => p.style[0] === STORM);
const clickToPlay = () => {
  b.pointer('down', { x: 800, y: 850 });
  b.pointer('up', { x: 800, y: 850 });
};
const box = ({ x, y }: Point, r = 70): Point[] => [
  { x: x - r, y: y - r }, { x: x + r, y: y - r }, { x: x + r, y: y + r }, { x: x - r, y: y + r },
];
/** Start a real round at once, without the change of boards. */
function realRound(): void {
  clickToPlay();
  b.click('skip');
  b.wait(0.6);
  expect(game.entering).toBe(false);
}

describe('change of boards', () => {
  it('takes under 0.6 s after practice; clock, decision time and drawing wait for it', async () => {
    await open();
    b.wait(1);
    clickToPlay();
    b.wait(0.5);
    game.close(GUIDE);
    while (game.reveal) b.wait(TICK);
    const opening = game.world;
    expect(game.guide).toBe(false);
    let seconds = 0;
    while (game.entering) {
      expect(game.world.t).toBe(0);
      b.pointer('down', { x: 300, y: 300 });
      expect(game.line).toBeNull();
      b.pointer('up', { x: 300, y: 300 });
      b.wait(TICK);
      seconds += TICK;
    }
    expect(seconds).toBeGreaterThan(0.4);
    expect(seconds).toBeLessThan(0.6);
    expect(game.world).toBe(opening);
    expect(game.world.t).toBe(0);
    expect(game['waitT']).toBe(0);
    b.wait(TICK);
    expect(game.world.t).toBeCloseTo(TICK);
    expect(game['waitT']).toBeCloseTo(TICK);
  });

  it('starts from the old board and ends exactly on the new one, without a jump in size', async () => {
    await open();
    b.wait(1);
    clickToPlay();
    b.wait(0.1);
    const clouds = () => b.frame.filter((p) => p.op === 'fill' && p.style[0] === '#fff' && p.at.length === 10);
    const before = clouds().map((p) => p.at.slice(6));
    b.click('skip');
    b.wait(TICK);
    const first = clouds().slice(0, before.length).map((p) => p.at.slice(6));
    first.forEach((at, i) => {
      expect(at[0]).toBe(before[i]![0]);
      expect(at[2]).toBeGreaterThan(0.95);
    });
    let sizes: number[] = [];
    while (game.entering) {
      b.wait(TICK);
      const now = clouds().slice(-game.world.groups.length).map((p) => p.at[8]!);
      now.forEach((s, i) => expect(Math.abs(s - (sizes[i] ?? 0))).toBeLessThan(0.35));
      sizes = now;
    }
    for (const s of sizes) expect(s).toBeCloseTo(1, 1);
  });

  it('searches one board per frame during the title, so the board is ready before it is needed', async () => {
    await open();
    for (let i = 1; i <= 205; i++) {
      b.wait(TICK);
      expect(game['opening'].tried).toBe(Math.min(i, 200));
    }
  });

  it('works when practice is skipped in the first moment', async () => {
    await open();
    b.wait(TICK);
    clickToPlay();
    b.click('skip');
    expect(game['opening'].tried).toBeLessThan(10);
    const { MIN_GAP, shortestNine } = await import('../src/core/opening');
    expect(Number.isFinite(shortestNine(game.world))).toBe(true);
    game.world.groups.forEach((a, i) =>
      game.world.groups.slice(0, i).forEach((c) => expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeGreaterThanOrEqual(MIN_GAP)),
    );
  });

  it('stops while the menu is open', async () => {
    await open();
    b.wait(1);
    clickToPlay();
    b.click('skip');
    b.wait(0.2);
    const at = game.enterT;
    b.key('Escape');
    b.wait(TICK);
    const frame = JSON.stringify(b.frame);
    b.wait(5);
    expect(game.enterT).toBe(at);
    expect(JSON.stringify(b.frame)).toBe(frame);
    b.key('Escape');
    b.wait(0.2);
    expect(game.entering).toBe(true);
    b.wait(0.2);
    expect(game.entering).toBe(false);
  });

  it.each(['quit', 'forgotten menu'])('%s in the middle: a clean title, and a new board for the next player', async (how) => {
    await open();
    b.wait(1);
    clickToPlay();
    b.click('skip');
    b.wait(0.2);
    const [left, abandoned] = [game.leaving, game.world];
    expect(left).not.toBeNull();
    b.key('Escape');
    if (how === 'quit') b.click('quit');
    else b.wait(46);
    b.wait(TICK);
    expect(game.state).toBe('idle');
    expect(game.panel).toBeNull();
    expect(game.leaving).toBeNull();
    expect(game.entering).toBe(false);
    expect(texts()).toContain('Click to play');
    expect(b.frame.filter((p) => p.style[0] === '#fff' && p.at.length === 10).length).toBe(game.world.groups.length);
    b.wait(1);
    clickToPlay();
    b.wait(0.1);
    expect(game.guide).toBe(true);
    b.click('skip');
    expect(game.world).not.toBe(abandoned);
    expect(game.leaving).not.toBe(left);
    const place = (w: World) => w.groups.map((g) => [g.x, g.y]);
    expect(place(game.world)).not.toEqual(place(abandoned));
  });
});

describe('storm clouds', () => {
  it('wait in the core until nobody is drawing or counting', () => {
    const w = new World(prng(8));
    w.t = 39.9;
    for (let i = 0; i < 300; i++) {
      w.t += TICK;
      w.step(TICK, true);
      expect(w.spikes.length).toBe(0);
    }
    w.step(TICK, false);
    expect(w.spikes.length).toBe(2);
    // Once there, they stay.
    w.step(TICK, true);
    expect(w.spikes.length).toBe(2);
  });

  it('wait in the game for the end of a line and of its count, then puff up in 0.3 s', async () => {
    await open();
    realRound();
    game.world.t = 39.8;
    b.pointer('down', { x: 20, y: 20 });
    b.wait(1);
    expect(game.world.t).toBeGreaterThan(40);
    expect(game.world.spikes.length).toBe(0);
    game.close(box(game.world.groups[0]!));
    while (game.reveal) {
      expect(game.world.spikes.length).toBe(0);
      b.wait(TICK);
    }
    b.wait(TICK);
    expect(game.world.spikes.length).toBe(2);
    const sizes: number[] = [];
    for (let i = 0; i < 20; i++) {
      sizes.push(storms()[0]!.at[8]!);
      b.wait(TICK);
    }
    expect(sizes[0]).toBeLessThan(0.2);
    expect(Math.max(...sizes)).toBeLessThan(1.2);
    expect(sizes.at(-1)).toBeCloseTo(1, 5);
  });

  it('are dark with a yellow bolt and no dots, and say so', async () => {
    await open();
    realRound();
    game.exact = 1;
    game.world.t = 39.99;
    b.wait(1);
    expect(texts()).toContain('Avoid the storm clouds!');
    expect(storms().length).toBe(2);
    expect(b.frame.filter((p) => p.style[0] === '#ffdf3d').length).toBe(2);
    expect(b.frame.filter((p) => p.style[0] === '#3367c2').length).toBe(game.world.dots.length);
    const s = game.world.spikes[0]!;
    game.close(box(s, 60));
    b.wait(0.5);
    expect(texts()).toContain('Zapped!');
    expect(JSON.stringify(b.record)).not.toMatch(/Spiked|red spikes/);
  });
});

describe('end screen', () => {
  const end = () => {
    game.world.t = 59.99;
    // The Last Loop passes without a loop: 0.5 s for the boards, then 9 s.
    b.wait(9.7);
    expect(game.state).toBe('end');
    return ['exact', 'streak', 'decision', 'precision'].map((id) => b.el(id).toString().replace(/<.*?>/g, ''));
  };

  it('shows decision time and precision, the percentage only once', async () => {
    await open();
    realRound();
    game['loops'] = 3;
    game.exact = 1;
    game['waits'] = [1.2, 2.4, 6];
    expect(end()).toEqual(['1 of 3', '0', '2.4 s', '33%']);
  });

  it('keeps one decimal, also for whole seconds', async () => {
    await open();
    realRound();
    game['loops'] = 1;
    game['waits'] = [2];
    expect(end().slice(2)).toEqual(['2.0 s', '0%']);
  });

  it('shows dashes without a loop', async () => {
    await open();
    realRound();
    expect(end()).toEqual(['0 of 0', '0', '–', '–']);
  });
});

// ----- The count -----

const LOOP: Point[] = [{ x: 200, y: 200 }, { x: 1400, y: 200 }, { x: 1400, y: 800 }, { x: 200, y: 800 }];
/** Far from every other cloud, so its size changes nothing else. */
const EXTRA = { x: 1250, y: 500 };

/** Count 4 + 4 dots, plus one more cloud with 0 to 4 dots. Every frame and sound up to the end of the freeze. */
async function countTo(sum: number, streak: number) {
  await open();
  realRound();
  const w = new World(prng(4));
  w.groups = [];
  w.dots = [];
  w.addAt(400, 350, 4);
  w.addAt(500, 640, 4);
  if (sum > 8) w.addAt(EXTRA.x, EXTRA.y, (sum - 8) as 1 | 2 | 3 | 4);
  game.world = w;
  game.streak = streak;
  game.score = 900;
  const start = b.record.length;
  game.close(LOOP);
  expect(game.reveal!.sum).toBe(sum);
  const lines: string[] = [];
  let seen = start;
  /** Everything but the extra cloud itself. */
  const others = (p: Paint) => {
    const what = p.what as (string | number)[];
    const at = p.at.length === 10 ? { x: p.at[6]!, y: p.at[7]! } : what[0] === 'A' ? { x: +what[1]!, y: +what[2]! } : null;
    return !at || !inPoly(box(EXTRA, 130), at.x, at.y);
  };
  let result: string[] = [];
  while (!result.length) {
    b.wait(TICK);
    const news = b.record.slice(seen).map((line) =>
      line.startsWith('[{"op"') ? JSON.stringify((JSON.parse(line) as Paint[]).filter(others)) : line,
    );
    seen = b.record.length;
    // The freeze ends with the result, or with dot 9 when there are more to count.
    if (game.reveal!.done || game.reveal!.shown > 8) result = news;
    else lines.push(...news);
  }
  b.close();
  return { lines, result };
}

describe('the secret of dot 8', () => {
  it.each([0, 4])('8, 9, 10, 11 and 12 look and sound the same until the freeze ends (streak %i)', async (streak) => {
    const eight = await countTo(8, streak);
    expect(eight.lines.length).toBeGreaterThan(60);
    expect(eight.lines.some((line) => line.includes('"kind":"tone"'))).toBe(true);
    const results = [eight.result];
    for (const sum of [9, 10, 11, 12]) {
      const other = await countTo(sum, streak);
      expect(other.lines.length).toBe(eight.lines.length);
      expect(other.lines.findIndex((line, i) => line !== eight.lines[i])).toBe(-1);
      results.push(other.result);
    }
    // The comparison would notice a difference: right after the freeze there is one.
    expect(results[1]).not.toEqual(results[0]);
    expect(results[1]).not.toEqual(results[2]);
  });
});

describe('payoff for exactly 9', () => {
  /** Frames from the result until play goes on. */
  async function payoff(streak: number, poly = LOOP) {
    await open();
    realRound();
    const w = game.world;
    w.groups = [];
    w.dots = [];
    const c = { x: (poly[0]!.x + poly[2]!.x) / 2, y: (poly[0]!.y + poly[2]!.y) / 2 };
    for (const [dx, dy, n] of [[-10, 0, 4], [0, 10, 3], [10, 0, 2]] as const) w.addAt(c.x + dx, c.y + dy, n);
    game.streak = streak - 1;
    game.close(poly);
    while (!game.reveal!.done) b.wait(TICK);
    const frames: Paint[][] = [];
    while (game.reveal) {
      frames.push(b.frame);
      b.wait(TICK);
    }
    return frames;
  }
  const effect = (frame: Paint[]) => {
    const has = (p: Paint, color: string) => p.op === 'stroke' && new RegExp(`^${color}..$`).test(String(p.style[0]));
    const nine = frame.find((p) => p.op === 'text' && (p.what as [string])[0] === '9')!;
    return {
      rings: frame.filter((p) => has(p, '#7dffb0')).length,
      sparks: frame.filter((p) => has(p, '#ffe45c')).flatMap((p) => (p.what as unknown[]).filter((x) => x === 'M')).length,
      nine: +/800 ([\d.]+)px/.exec(String(nine.style.find((s) => String(s).includes('px'))))![1]!,
    };
  };

  it('grows with every step of the streak and is over in about 0.9 s', async () => {
    let last = { rings: 0, sparks: 0, nine: 0 };
    for (const streak of [1, 2, 3, 4, 5]) {
      const frames = await payoff(streak);
      expect(frames.length * TICK).toBeGreaterThan(0.85);
      expect(frames.length * TICK).toBeLessThan(0.95);
      const all = frames.map(effect);
      const peak = {
        rings: Math.max(...all.map((e) => e.rings)),
        sparks: Math.max(...all.map((e) => e.sparks)),
        nine: Math.max(...all.map((e) => e.nine)),
      };
      for (const key of ['rings', 'sparks', 'nine'] as const) expect(peak[key]).toBeGreaterThan(last[key]);
      expect(all.at(-1)).toMatchObject({ rings: 0, sparks: 0 });
      last = peak;
      b.close();
    }
  });

  it('never shakes the screen, fills it, or covers the score and the clock', async () => {
    // A loop in the top left corner, right under the score.
    for (const poly of [box({ x: 170, y: 190 }, 90), box({ x: 1430, y: 190 }, 90)]) {
      for (const frame of await payoff(5, poly)) {
        const sky = frame.filter((p) => p.op === 'fill' && (p.what as unknown[]).length === 4);
        expect(sky.length).toBe(1);
        for (const p of frame) expect(p.at.slice(0, 6)).toEqual([1, 0, 0, 1, 0, 0]);
        const top = (s: RegExp) => frame.findIndex((p) => p.op === 'text' && s.test((p.what as [string])[0]));
        const glow = frame.findLastIndex((p) => p.op === 'stroke' && /^#(7dffb0|ffe45c)..$/.test(String(p.style[0])));
        expect(top(/^4,500$/)).toBeGreaterThan(glow);
        expect(top(/^\d\d$/)).toBeGreaterThan(glow);
        // The big 9 and the words start below the score.
        for (const p of frame) {
          const [words, , y] = p.what as [string, number, number];
          if (p.op === 'text' && /^(9|EXACTLY)/.test(words)) {
            const size = +/800 ([\d.]+)px/.exec(String(p.style.find((s) => String(s).includes('px'))))![1]!;
            expect(y - 0.8 * size).toBeGreaterThan(125);
          }
        }
      }
      b.close();
    }
  });
});
