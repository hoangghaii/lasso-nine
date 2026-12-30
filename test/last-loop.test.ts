/** The Last Loop, played with the real game in the fake browser. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { body, LOOKS, type Dots } from '../src/core/clouds';
import { inPoly, type Point } from '../src/core/geometry';
import { judgeLast, LAST_CANDIDATES } from '../src/core/last-loop';
import { MIN_GAP, OpeningSearch } from '../src/core/opening';
import { prng } from '../src/core/random';
import { COUNT, INK, ROUND, World } from '../src/core/world';
import type { Game } from '../src/game';
import { FakeBrowser, type Paint } from './fake-browser';
import { combos, dist, grow, perimeter } from './loops';

const NOON = new Date(2027, 0, 5, 12).getTime();
const TICK = 1 / 60;
const LOG = 'nine-log-v3';

let b: FakeBrowser;
let game: Game;

/** The game as main.ts starts it, but with the Game object within reach. */
async function open(): Promise<void> {
  b = new FakeBrowser(html, new Map(), NOON);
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
afterEach(() => b?.close());

const said = (frame: Paint[]) => frame.filter((p) => p.op === 'text').map((p) => (p.what as [string])[0]);
const texts = () => said(b.frame);
const evening = () => b.frame.filter((p) => p.op === 'fill' && (p.what as unknown[]).length === 4).length === 2;
const saved = () => JSON.parse(b.storage.get(LOG) ?? '[]') as { score: number; exact: number; loops: number; best: number; wait: number }[];
const saves = () => b.record.filter((line) => line.startsWith(`store ${LOG}`)).length;
const until = (done: () => boolean, limit = 20) => {
  let seconds = 0;
  for (; !done(); seconds += TICK) {
    if (seconds > limit) throw new Error('waited too long');
    b.wait(TICK);
  }
  return seconds;
};
const box = ({ x, y }: Point, r = 70): Point[] => [
  { x: x - r, y: y - r }, { x: x + r, y: y - r }, { x: x + r, y: y + r }, { x: x - r, y: y + r },
];
const LOOP: Point[] = [{ x: 200, y: 200 }, { x: 1400, y: 200 }, { x: 1400, y: 800 }, { x: 200, y: 800 }];

/** A real round, a moment before its end. */
async function lateRound(): Promise<void> {
  await open();
  b.pointer('down', { x: 800, y: 850 });
  b.pointer('up', { x: 800, y: 850 });
  b.click('skip');
  b.wait(0.6);
  game.world.t = ROUND - 0.05;
}
/** The first moment in which the Last Loop can be drawn. */
async function lastLoop(): Promise<void> {
  await lateRound();
  until(() => game.last);
  until(() => !game.entering);
}
/** Only these clouds, all inside LOOP. */
function board(...sizes: Dots[]): void {
  const w = new World(prng(4));
  w.groups = [];
  w.dots = [];
  sizes.forEach((n, i) => w.addAt([400, 500, 1250][i]!, [350, 640, 500][i]!, n));
  game.world = w;
}

describe('board of the Last Loop', () => {
  it('200 seeds: always a loop for 9, 28 dots, clouds 200 apart', () => {
    for (let seed = 1000; seed < 1200; seed++) {
      const search = new OpeningSearch(prng(seed), LAST_CANDIDATES);
      for (let i = 0; i < 10; i++) search.search();
      const w = search.take();
      const works = [3, 4].some((size) =>
        combos(w.groups, size, 9).some((set) => {
          const loop = grow(set, 60);
          const { sum, bad } = w.take(loop);
          return sum === 9 && !bad && perimeter(loop) < INK;
        }),
      );
      expect(works, `seed ${seed}`).toBe(true);
      expect(w.dots.length).toBe(COUNT);
      w.groups.forEach((a, i) => w.groups.slice(0, i).forEach((c) => expect(dist(a, c)).toBeGreaterThanOrEqual(MIN_GAP)));
    }
  });

  it('is searched one board per frame during the round, 10 in all', async () => {
    await lateRound();
    game.world.t = 0;
    const search = game['lastBoard'];
    let before = search.tried;
    for (let i = 0; i < 60; i++) {
      b.wait(TICK);
      expect(search.tried - before).toBeLessThanOrEqual(1);
      before = search.tried;
    }
    expect(search.tried).toBe(10);
    game.world.t = ROUND - 0.01;
    b.wait(0.1);
    expect(game.last).toBe(true);
    expect(search.tried).toBe(10);
  });

  it('goes on one board per frame when none of the 10 qualified', () => {
    const search = new OpeningSearch(prng(3), LAST_CANDIDATES);
    search.tried = 10; // as if all of them had been crowded
    search.search();
    expect(search.tried).toBe(11);
  });

  it('comes in over 0.5 s with the evening sky; no storms, and the clouds stand still', async () => {
    await lateRound();
    game.world.t = 45;
    b.wait(0.5);
    expect(game.world.spikes.length).toBe(2);
    expect(evening()).toBe(false);
    game.world.t = ROUND - 0.01;
    b.wait(TICK);
    expect(game.last).toBe(true);
    const time = until(() => !game.entering);
    expect(time).toBeGreaterThan(0.4);
    expect(time).toBeLessThan(0.6);
    expect(evening()).toBe(true);
    const places = () => game.world.groups.map((g) => [g.x, g.y]);
    const before = places();
    b.wait(4);
    const c = game.world.groups[0]!;
    b.pointer('down', { x: 20, y: 20 });
    b.wait(1);
    game.close(box(c));
    until(() => game.state === 'end', 8);
    expect(places()).toEqual(before);
    expect(game.world.spikes).toEqual([]);
    expect(evening()).toBe(false);
  });
});

describe('score of the Last Loop', () => {
  it.each([0, 2, 5])('exactly 9 is worth 3,000 after a streak of %i, and says so', async (streak) => {
    await lastLoop();
    board(4, 4, 1);
    game.score = 1200;
    game.streak = streak;
    game.close(LOOP);
    until(() => game.reveal!.done > 0);
    b.wait(TICK);
    expect(texts()).toContain('EXACTLY 9!  +3,000');
    expect(texts()).toContain('4,200');
    expect(game.reveal!.level).toBe(5);
    const shown = until(() => game.state === 'end');
    expect(shown).toBeGreaterThan(1.7);
    expect(shown).toBeLessThan(1.9);
    expect(saved()).toMatchObject([{ score: 4200, exact: 1, loops: 1, best: Math.min(5, streak + 1) }]);
  });

  it.each([[8, [4, 4], '1 short!'], [10, [4, 4, 2], '1 too many!'], [5, [4, 1], '4 short']] as [number, Dots[], string][])(
    '%i dots score nothing',
    async (_, sizes, words) => {
      await lastLoop();
      board(...sizes);
      game.score = 1200;
      game.streak = 3;
      game.close(LOOP);
      until(() => game.reveal!.done > 0);
      b.wait(TICK);
      expect(texts()).toContain(words);
      until(() => game.state === 'end');
      expect(saved()).toMatchObject([{ score: 1200, exact: 0, loops: 1 }]);
    },
  );

  it('core: only 9 scores, whatever the streak', () => {
    for (let sum = 0; sum <= 20; sum++)
      for (let streak = 0; streak <= 5; streak++) expect(judgeLast({ sum }, streak).pts).toBe(sum === 9 ? 3000 : 0);
  });
});

describe('the 9 seconds', () => {
  it('nothing drawn, also by someone who stopped 10 s earlier: the round ends and is saved once', async () => {
    await lateRound();
    game['idleT'] = 10;
    until(() => game.last);
    until(() => !game.entering);
    expect(texts()).toEqual(expect.arrayContaining(['LAST LOOP! Everybody help!', 'One loop. Exactly 9 wins +3,000', '9']));
    const time = until(() => game.state !== 'play');
    expect(time).toBeCloseTo(9, 1);
    expect(game.state).toBe('end');
    b.wait(2);
    expect(saved().length).toBe(1);
    expect(saves()).toBe(1);
  });

  it('stop while a line is drawn; the line has 6 s', async () => {
    await lastLoop();
    b.wait(2);
    const left = game.lastT;
    b.pointer('down', { x: 20, y: 20 });
    b.wait(5.9);
    expect(game.line).not.toBeNull();
    expect(game.lastT).toBe(left);
    b.wait(0.2);
    expect(game.line).toBeNull();
    expect(game.lastT).toBeLessThan(left);
  });

  it('small and empty loops do not use up the try, and their waiting time carries over', async () => {
    await lastLoop();
    board(4, 4, 1);
    b.wait(1);
    game.close(box({ x: 800, y: 450 }, 10));
    game.close(box({ x: 800, y: 100 }, 60));
    expect(game.reveal).toBeNull();
    b.wait(1);
    game.close(LOOP);
    expect(game.reveal!.sum).toBe(9);
    until(() => game.state === 'end');
    expect(saved()).toMatchObject([{ loops: 1, wait: 2 }]);
  });

  it('stop while the menu is open; it drops the line but not the try', async () => {
    await lastLoop();
    b.pointer('down', { x: 300, y: 300 });
    b.wait(0.2);
    b.key('Escape');
    expect(game.line).toBeNull();
    const left = game.lastT;
    b.wait(20);
    expect(game.lastT).toBe(left);
    b.key('Escape');
    b.wait(TICK);
    expect(game.lastT).toBeLessThan(left);
    expect(game.press({ x: 300, y: 300 })).toBe(true);
  });
});

describe('around the Last Loop', () => {
  it('a line in progress at 60 s goes with the old sky, and letting go does nothing', async () => {
    await lateRound();
    b.pointer('down', { x: 300, y: 300 });
    b.pointer('move', { x: 600, y: 300 });
    b.pointer('move', { x: 600, y: 700 });
    until(() => game.last);
    expect(game.line).toBeNull();
    b.pointer('up', { x: 600, y: 700 });
    expect(game.reveal).toBeNull();
    // Not even a new line before the board has arrived.
    expect(game.press({ x: 300, y: 300 })).toBe(false);
    until(() => !game.entering);
    expect(game.line).toBeNull();
    expect(game.press({ x: 300, y: 300 })).toBe(true);
    expect(game['loops']).toBe(0);
  });

  it('time runs out during a count: the count is finished and scored first', async () => {
    await lateRound();
    board(4, 4, 1);
    game.close(LOOP);
    game.world.t = ROUND + 0.01;
    while (game.reveal) {
      expect(game.last).toBe(false);
      b.wait(TICK);
    }
    expect(game.score).toBe(900);
    b.wait(TICK * 2);
    expect(game.last).toBe(true);
    until(() => game.state === 'end');
    expect(saved()).toMatchObject([{ score: 900, exact: 1, loops: 1 }]);
  });

  it.each(['quit', 'forgotten menu'])('%s: nothing saved, and the next round starts clean', async (how) => {
    await lastLoop();
    b.wait(3);
    b.key('Escape');
    if (how === 'quit') b.click('quit');
    else b.wait(46);
    b.wait(TICK);
    expect(game.state).toBe('idle');
    expect(evening()).toBe(false);
    expect(saved()).toEqual([]);
    b.pointer('down', { x: 800, y: 850 });
    b.pointer('up', { x: 800, y: 850 });
    b.click('skip');
    b.wait(0.6);
    expect(game.last).toBe(false);
    expect(evening()).toBe(false);
    game.world.t = ROUND - 0.01;
    b.wait(0.1);
    expect(game.last).toBe(true);
    until(() => !game.entering);
    expect(game.lastT).toBeCloseTo(9, 1);
  });
});

describe('texts of the Last Loop', () => {
  it('leave room for a five-digit score, the countdown and the highest cloud', async () => {
    await lastLoop();
    game.score = 88_888;
    b.wait(TICK);
    const find = (s: string) => {
      const p = b.frame.find((p) => p.op === 'text' && p.style.length === 3 && (p.what as [string])[0] === s)!;
      const size = +/800 ([\d.]+)px/.exec(String(p.style[1]))![1]!;
      const [, x, y] = p.what as [string, number, number];
      return { x, size, bottom: y + 0.3 * size, half: 0.35 * size * s.length };
    };
    const highest = Math.max(
      ...([1, 2, 3, 4] as const).flatMap((n) =>
        Array.from({ length: LOOKS }, (_, v) => Math.max(...body(n, v).puffs.map(([, y, k]) => k - y))),
      ),
    );
    // Fresh clouds sit at y = 170 or lower, bob by 3 and may have an outline of 7.
    const cloudTop = 170 - highest - 3 - 7;
    const [score, clock] = [find('88,888'), find('9')];
    expect(clock.size).toBeGreaterThan(48);
    for (const s of ['LAST LOOP! Everybody help!', 'One loop. Exactly 9 wins +3,000']) {
      const line = find(s);
      expect(line.bottom).toBeLessThan(cloudTop);
      expect(line.x - line.half).toBeGreaterThan(score.x + 2 * score.half);
      expect(line.x + line.half).toBeLessThan(clock.x - 2 * clock.half);
    }
  });
});

describe('the secret of dot 8 in the Last Loop', () => {
  /** Far from the other clouds, so its size changes nothing else. */
  const EXTRA = { x: 1250, y: 500 };
  /** Every frame and sound up to the end of the freeze, without the extra cloud itself. */
  async function countTo(sum: number) {
    await lastLoop();
    board(4, 4, ...(sum > 8 ? [(sum - 8) as Dots] : []));
    game.streak = 2;
    game.score = 900;
    let seen = b.record.length;
    game.close(LOOP);
    const others = (p: Paint) => {
      const what = p.what as (string | number)[];
      const at = p.at.length === 10 ? { x: p.at[6]!, y: p.at[7]! } : what[0] === 'A' ? { x: +what[1]!, y: +what[2]! } : null;
      return !at || !inPoly(box(EXTRA, 130), at.x, at.y);
    };
    const lines: string[] = [];
    let frozen = 0;
    for (;;) {
      b.wait(TICK);
      const news = b.record.slice(seen).map((line) =>
        line.startsWith('[{"op"') ? JSON.stringify((JSON.parse(line) as Paint[]).filter(others)) : line,
      );
      seen = b.record.length;
      if (game.reveal!.done || game.reveal!.shown > 8) {
        b.close();
        return { lines, frozen, result: news };
      }
      if (game.reveal!.shown === 8) frozen += TICK;
      lines.push(...news);
    }
  }

  it('8, 9, 10 and 12 look and sound the same until the 1.4 s are over', async () => {
    const eight = await countTo(8);
    expect(eight.frozen).toBeCloseTo(1.4, 1);
    expect(eight.lines.some((line) => line.includes('"kind":"tone"'))).toBe(true);
    for (const sum of [9, 10, 12]) {
      const other = await countTo(sum);
      expect(other.lines.length).toBe(eight.lines.length);
      expect(other.lines.findIndex((line, i) => line !== eight.lines[i])).toBe(-1);
      expect(other.result).not.toEqual(eight.result);
    }
  });
});
